import { addEdge, applyEdgeChanges, applyNodeChanges } from '@xyflow/react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { NODE_KINDS, createWorkflowNode } from '../constants/nodeCatalog.js';
import {
  collectNodeInputs,
  getNodeOutputAssets,
  sanitizeNodesForPersistence,
  topologicalNodeIds,
} from '../utils/workflow.js';

function createEmptyFlow() {
  return {
    nodes: [],
    edges: [],
  };
}

async function runNodeRequest(payload) {
  const response = await fetch('/api/run-node', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.error ?? 'Node execution failed.');
  }

  return json;
}

function updateNodeInArray(nodes, nodeId, updater) {
  return nodes.map((node) => (node.id === nodeId ? updater(node) : node));
}

async function executeSingleNode(get, set, nodeId) {
  try {
    const state = get();
    const node = state.nodes.find((item) => item.id === nodeId);

    if (!node) {
      return;
    }

    if (node.data.kind === NODE_KINDS.NOTE) {
      return;
    }

    if (node.data.kind === NODE_KINDS.UPLOAD) {
      if (!node.data.uploadedAsset) {
        throw new Error('Upload node cần file local trước khi run.');
      }

      set((current) => ({
        nodes: updateNodeInArray(current.nodes, nodeId, (currentNode) => ({
          ...currentNode,
          data: {
            ...currentNode.data,
            status: 'success',
            error: '',
            overview: `Ready: ${currentNode.data.uploadedAsset.name} đã sẵn sàng cho downstream node.`,
          },
        })),
      }));

      return;
    }

    set((current) => ({
      nodes: updateNodeInArray(current.nodes, nodeId, (currentNode) => ({
        ...currentNode,
        data: {
          ...currentNode.data,
          status: 'running',
          error: '',
          overview: 'Đang gọi Gemini API và chờ phản hồi...',
        },
      })),
    }));

    const latestState = get();
    const latestNode = latestState.nodes.find((item) => item.id === nodeId);
    const inputAssets = collectNodeInputs(nodeId, latestState.nodes, latestState.edges);

    const result = await runNodeRequest({
      nodeId,
      kind: latestNode.data.kind,
      apiKey: latestNode.data.apiKey,
      prompt: latestNode.data.prompt,
      model: latestNode.data.model,
      settings: latestNode.data.settings,
      inputAssets,
      turns: latestNode.data.turns,
      currentOutputs: getNodeOutputAssets(latestNode),
    });

    set((current) => ({
      nodes: updateNodeInArray(current.nodes, nodeId, (currentNode) => ({
        ...currentNode,
        data: {
          ...currentNode.data,
          status: 'success',
          error: '',
          overview: result.overview,
          turns:
            currentNode.data.kind === NODE_KINDS.MULTI_TURN_IMAGE_EDITING
              ? [
                  ...currentNode.data.turns,
                  {
                    id: crypto.randomUUID(),
                    prompt: currentNode.data.prompt,
                    summary: result.turnSummary ?? result.overview,
                    createdAt: new Date().toISOString(),
                  },
                ]
              : currentNode.data.turns,
          outputs: {
            items: result.outputs?.items ?? [],
            text: result.outputs?.text ?? '',
            meta: result.outputs?.meta ?? {},
            updatedAt: new Date().toISOString(),
          },
        },
      })),
    }));
  } catch (error) {
    set((current) => ({
      nodes: updateNodeInArray(current.nodes, nodeId, (node) => ({
        ...node,
        data: {
          ...node.data,
          status: 'error',
          error: error.message,
          overview: error.message,
        },
      })),
    }));

    throw error;
  }
}

const initialFlow = createEmptyFlow();

export const useWorkflowStore = create(
  persist(
    (set, get) => ({
      nodes: initialFlow.nodes,
      edges: initialFlow.edges,
      selectedNodeId: null,
      isRunningFlow: false,
      previewAsset: null,

      onNodesChange: (changes) => {
        set((state) => ({
          nodes: applyNodeChanges(changes, state.nodes),
        }));
      },

      onEdgesChange: (changes) => {
        set((state) => ({
          edges: applyEdgeChanges(changes, state.edges),
        }));
      },

      onConnect: (connection) => {
        set((state) => ({
          edges: addEdge(
            {
              ...connection,
              id: `edge-${crypto.randomUUID()}`,
              animated: true,
              type: 'deletable',
            },
            state.edges,
          ),
        }));
      },

      setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),

      openPreviewAsset: (previewAsset) => set({ previewAsset }),
      closePreviewAsset: () => set({ previewAsset: null }),

      addNodeAtPosition: (kind, position) => {
        set((state) => {
          const node = createWorkflowNode(kind, position);
          return {
            nodes: [...state.nodes, node],
            selectedNodeId: node.id,
          };
        });
      },

      deleteNode: (nodeId) => {
        set((state) => ({
          nodes: state.nodes.filter((node) => node.id !== nodeId),
          edges: state.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
          selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        }));
      },

      deleteEdge: (edgeId) => {
        set((state) => ({
          edges: state.edges.filter((edge) => edge.id !== edgeId),
        }));
      },

      patchNodeData: (nodeId, patch) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              ...patch,
            },
          })),
        }));
      },

      patchNodeSettings: (nodeId, patch) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              settings: {
                ...node.data.settings,
                ...patch,
              },
            },
          })),
        }));
      },

      toggleNodeDetails: (nodeId) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              detailsOpen: !node.data.detailsOpen,
            },
          })),
        }));
      },

      setNodeUpload: (nodeId, asset) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              status: 'success',
              error: '',
              overview: `Đã nạp ${asset.name} (${asset.kind}) vào flow.`,
              uploadedAsset: asset,
              outputs: {
                items: [asset],
                text: '',
                meta: {
                  fileName: asset.name,
                  mimeType: asset.mimeType,
                  fileSize: asset.size,
                },
                updatedAt: new Date().toISOString(),
              },
            },
          })),
          selectedNodeId: nodeId,
        }));
      },

      clearNodeOutput: (nodeId) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              status: 'idle',
              error: '',
              overview:
                node.data.kind === NODE_KINDS.UPLOAD
                  ? 'Upload ảnh hoặc video local để dùng cho các node phía sau.'
                  : 'Đã xóa output gần nhất.',
              outputs: {
                items: [],
                text: '',
                meta: {},
                updatedAt: null,
              },
              uploadedAsset: node.data.kind === NODE_KINDS.UPLOAD ? null : node.data.uploadedAsset,
              turns: node.data.kind === NODE_KINDS.MULTI_TURN_IMAGE_EDITING ? [] : node.data.turns,
            },
          })),
        }));
      },

      resetAllResults: () => {
        set((state) => ({
          nodes: state.nodes.map((node) => ({
            ...node,
            data: {
              ...node.data,
              status: 'idle',
              error: '',
              outputs: {
                items: [],
                text: '',
                meta: {},
                updatedAt: null,
              },
              overview:
                node.data.kind === NODE_KINDS.UPLOAD
                  ? 'Upload lại media local nếu muốn chạy tiếp.'
                  : 'Đã reset output. Sẵn sàng chạy lại.',
              turns: node.data.kind === NODE_KINDS.MULTI_TURN_IMAGE_EDITING ? [] : node.data.turns,
            },
          })),
        }));
      },

      clearCanvas: () => {
        set({
          nodes: [],
          edges: [],
          selectedNodeId: null,
          isRunningFlow: false,
        });
      },

      clearMultiTurnHistory: (nodeId) => {
        set((state) => ({
          nodes: updateNodeInArray(state.nodes, nodeId, (node) => ({
            ...node,
            data: {
              ...node.data,
              turns: [],
              overview: 'Đã xóa history edit nhiều lượt cho node này.',
            },
          })),
        }));
      },

      runNode: async (nodeId) => {
        const state = get();
        const currentNode = state.nodes.find((node) => node.id === nodeId);
        if (!currentNode || currentNode.data.kind === NODE_KINDS.NOTE) {
          return;
        }

        const dependencyIds = [];
        const visited = new Set();

        function visit(currentNodeId) {
          if (visited.has(currentNodeId)) {
            return;
          }

          visited.add(currentNodeId);
          state.edges
            .filter((edge) => edge.target === currentNodeId)
            .forEach((edge) => {
              visit(edge.source);
              dependencyIds.push(edge.source);
            });
        }

        visit(nodeId);

        try {
          for (const dependencyId of Array.from(new Set(dependencyIds))) {
            const dependencyNode = get().nodes.find((node) => node.id === dependencyId);
            const hasOutput = getNodeOutputAssets(dependencyNode).length > 0;
            if (!hasOutput || dependencyNode?.data?.kind === NODE_KINDS.UPLOAD) {
              await executeSingleNode(get, set, dependencyId);
            }
          }

          await executeSingleNode(get, set, nodeId);
        } catch (error) {
          set((current) => ({
            nodes: updateNodeInArray(current.nodes, nodeId, (node) => ({
              ...node,
              data: {
                ...node.data,
                status: 'error',
                error: error.message,
                overview: error.message,
              },
            })),
          }));
        }
      },

      runFlow: async () => {
        set({ isRunningFlow: true });
        const orderedNodeIds = topologicalNodeIds(get().nodes, get().edges).filter((nodeId) => {
          const node = get().nodes.find((item) => item.id === nodeId);
          return node?.data?.kind !== NODE_KINDS.NOTE;
        });

        try {
          for (const nodeId of orderedNodeIds) {
            await executeSingleNode(get, set, nodeId);
          }
        } catch (error) {
          const selectedNodeId = get().selectedNodeId;
          if (selectedNodeId) {
            set((current) => ({
              nodes: updateNodeInArray(current.nodes, selectedNodeId, (node) => ({
                ...node,
                data: {
                  ...node.data,
                  status: 'error',
                  error: error.message,
                  overview: error.message,
                },
              })),
            }));
          }
        } finally {
          set({ isRunningFlow: false });
        }
      },
    }),
    {
      name: 'gemini-media-flow-studio-v2',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        nodes: sanitizeNodesForPersistence(state.nodes),
        edges: state.edges,
        selectedNodeId: state.selectedNodeId,
      }),
    },
  ),
);
