import JSZip from 'jszip';
import { NODE_KINDS } from '../constants/nodeCatalog.js';

export function inferAssetKind(mimeType = '', fileName = '') {
  if (mimeType.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(fileName)) {
    return 'image';
  }

  if (mimeType.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(fileName)) {
    return 'video';
  }

  return 'binary';
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error ?? new Error('Cannot read file.'));
    reader.readAsDataURL(file);
  });
}

export function humanFileSize(bytes = 0) {
  if (!bytes) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** unitIndex;
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatTimestamp(value) {
  if (!value) {
    return 'Chưa chạy';
  }

  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(value));
}

export function getNodeOutputAssets(node) {
  if (!node?.data) {
    return [];
  }

  if (node.data.kind === NODE_KINDS.UPLOAD && node.data.uploadedAsset) {
    return [node.data.uploadedAsset];
  }

  return node.data.outputs?.items ?? [];
}

export function dedupeAssets(assets = []) {
  const seen = new Set();
  return assets.filter((asset) => {
    const key = asset.assetId ?? asset.id ?? asset.url ?? asset.name;
    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function collectNodeInputs(nodeId, nodes, edges) {
  const assetsByHandle = {};

  edges
    .filter((edge) => edge.target === nodeId)
    .forEach((edge) => {
      const sourceNode = nodes.find((node) => node.id === edge.source);
      const sourceAssets = getNodeOutputAssets(sourceNode);
      const targetHandle = edge.targetHandle ?? 'default';

      assetsByHandle[targetHandle] = dedupeAssets([
        ...(assetsByHandle[targetHandle] ?? []),
        ...sourceAssets.map((asset) => ({
          ...asset,
          sourceNodeId: sourceNode?.id,
          sourceNodeKind: sourceNode?.data?.kind,
          viaHandle: targetHandle,
        })),
      ]);
    });

  return {
    assetsByHandle,
    allAssets: dedupeAssets(Object.values(assetsByHandle).flat()),
  };
}

export function topologicalNodeIds(nodes, edges) {
  const visited = new Set();
  const visiting = new Set();
  const ordered = [];
  const outgoingMap = new Map();

  edges.forEach((edge) => {
    const outgoing = outgoingMap.get(edge.source) ?? [];
    outgoing.push(edge.target);
    outgoingMap.set(edge.source, outgoing);
  });

  function visit(nodeId) {
    if (visited.has(nodeId) || visiting.has(nodeId)) {
      return;
    }

    visiting.add(nodeId);
    const outgoing = outgoingMap.get(nodeId) ?? [];
    outgoing.forEach(visit);
    visiting.delete(nodeId);
    visited.add(nodeId);
    ordered.unshift(nodeId);
  }

  nodes.forEach((node) => visit(node.id));
  return ordered;
}

export function sanitizeNodesForPersistence(nodes) {
  return nodes.map((node) => ({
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
      uploadedAsset: null,
    },
  }));
}

export function getDurationOptions(model = '') {
  if (model.startsWith('veo-2.0')) {
    return [5, 6, 8];
  }

  return [4, 6, 8];
}

export function fileExtensionFromMime(mimeType = '', fallbackName = '') {
  const mimeMap = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };

  if (mimeMap[mimeType]) {
    return mimeMap[mimeType];
  }

  const nameMatch = /\.([a-z0-9]+)$/i.exec(fallbackName);
  return nameMatch?.[1]?.toLowerCase() ?? (mimeType.startsWith('video/') ? 'mp4' : 'png');
}

export async function downloadAssetWithName(asset, fileName) {
  const source = asset.url ?? asset.dataUrl;
  if (!source) {
    return;
  }

  const response = await fetch(source);
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}

export async function downloadAssetsArchive(assets, archiveName = 'media-flow-assets.zip') {
  const normalizedAssets = dedupeAssets(assets);
  if (!normalizedAssets.length) {
    return;
  }

  const zip = new JSZip();
  let imageIndex = 0;
  let videoIndex = 0;
  let binaryIndex = 0;

  for (const asset of normalizedAssets) {
    const source = asset.url ?? asset.dataUrl;
    if (!source) {
      continue;
    }

    const response = await fetch(source);
    const buffer = await response.arrayBuffer();
    const extension = fileExtensionFromMime(asset.mimeType, asset.name);

    if (asset.kind === 'video') {
      videoIndex += 1;
      zip.file(`videos/video-${videoIndex}.${extension}`, buffer);
      continue;
    }

    if (asset.kind === 'image') {
      imageIndex += 1;
      zip.file(`images/image-${imageIndex}.${extension}`, buffer);
      continue;
    }

    binaryIndex += 1;
    zip.file(`files/file-${binaryIndex}.${extension}`, buffer);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const anchor = document.createElement('a');
  const blobUrl = URL.createObjectURL(blob);
  anchor.href = blobUrl;
  anchor.download = archiveName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}
