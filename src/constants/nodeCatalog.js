export const NODE_KINDS = {
  NOTE: 'note',
  UPLOAD: 'upload',
  IMAGE_GENERATION: 'image-generation',
  IMAGE_EDITING: 'image-editing',
  MULTI_TURN_IMAGE_EDITING: 'multi-turn-image-editing',
  IMAGEN_GENERATION: 'imagen-generation',
  TEXT_TO_VIDEO: 'text-to-video',
  IMAGE_TO_VIDEO: 'image-to-video',
  MERGE_VIDEOS: 'merge-videos',
};

export const GEMINI_IMAGE_MODELS = [
  'gemini-3.1-flash-image-preview',
  'gemini-3.0-image-preview',
  'gemini-2.5-flash-image-preview',
];

export const IMAGEN_MODELS = [
  'imagen-4.0-generate-001',
  'imagen-4.0-fast-generate-001',
  'imagen-4.0-ultra-generate-001',
  'imagen-3.0-generate-002',
];

export const VIDEO_MODELS = [
  'veo-3.1-generate-preview',
  'veo-3.1-fast-generate-preview',
  'veo-3.0-generate-preview',
  'veo-3.0-fast-generate-preview',
  'veo-2.0-generate-001',
];

export const IMAGE_ASPECT_RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'];
export const VIDEO_ASPECT_RATIOS = ['16:9', '9:16'];
export const IMAGE_SIZES = ['auto', '1K', '2K'];
export const VIDEO_RESOLUTIONS = ['720p', '1080p'];
export const PERSON_GENERATION_OPTIONS = ['allow_all', 'allow_adult', 'dont_allow'];

export const NODE_LIBRARY = [
  {
    kind: NODE_KINDS.NOTE,
    title: 'Note',
    shortTitle: 'Note',
    description: 'Node ghi chú đơn giản để đặt text nhắc việc trong workflow.',
    accent: '#8c8c8c',
    category: 'Utility',
    handles: {
      targets: [],
      sources: [],
    },
  },
  {
    kind: NODE_KINDS.UPLOAD,
    title: 'Upload Media',
    shortTitle: 'Upload',
    description: 'Node nhập ảnh hoặc video từ máy để đẩy vào flow.',
    accent: '#2f6df4',
    category: 'Inputs',
    handles: {
      targets: [],
      sources: [{ id: 'asset', label: 'Asset' }],
    },
  },
  {
    kind: NODE_KINDS.IMAGE_GENERATION,
    title: 'Image Generation',
    shortTitle: 'Text to Image',
    description: 'Sinh ảnh bằng Gemini native image generation.',
    accent: '#ff7e47',
    category: 'Images',
    handles: {
      targets: [],
      sources: [{ id: 'images', label: 'Images' }],
    },
  },
  {
    kind: NODE_KINDS.IMAGE_EDITING,
    title: 'Image Editing',
    shortTitle: 'Edit Image',
    description: 'Chỉnh sửa ảnh dựa trên prompt và ảnh đầu vào.',
    accent: '#f3b53f',
    category: 'Images',
    handles: {
      targets: [{ id: 'image-input', label: 'Image input' }],
      sources: [{ id: 'edited-images', label: 'Edited image' }],
    },
  },
  {
    kind: NODE_KINDS.MULTI_TURN_IMAGE_EDITING,
    title: 'Multi-turn Image Editing',
    shortTitle: 'Multi-turn',
    description: 'Chuỗi edit nhiều lượt với lịch sử prompt trên cùng node.',
    accent: '#f05d97',
    category: 'Images',
    handles: {
      targets: [{ id: 'seed-image', label: 'Seed image' }],
      sources: [{ id: 'session-image', label: 'Session image' }],
    },
  },
  {
    kind: NODE_KINDS.IMAGEN_GENERATION,
    title: 'Generate Images using Imagen',
    shortTitle: 'Imagen',
    description: 'Node chuyên dụng cho Imagen model từ Google.',
    accent: '#6d57ff',
    category: 'Images',
    handles: {
      targets: [],
      sources: [{ id: 'imagen-output', label: 'Imagen output' }],
    },
  },
  {
    kind: NODE_KINDS.TEXT_TO_VIDEO,
    title: 'Text to Video',
    shortTitle: 'Text to Video',
    description: 'Sinh video từ prompt, có aspect ratio và resolution.',
    accent: '#0db292',
    category: 'Videos',
    handles: {
      targets: [
        { id: 'ref-1', label: 'Reference 1' },
        { id: 'ref-2', label: 'Reference 2' },
        { id: 'ref-3', label: 'Reference 3' },
      ],
      sources: [{ id: 'video-output', label: 'Video' }],
    },
  },
  {
    kind: NODE_KINDS.IMAGE_TO_VIDEO,
    title: 'Image to Video',
    shortTitle: 'Image to Video',
    description: 'Sinh video từ ảnh đầu vào, hỗ trợ last frame và refs.',
    accent: '#11a6c4',
    category: 'Videos',
    handles: {
      targets: [
        { id: 'image', label: 'Primary image' },
        { id: 'last-frame', label: 'Last frame' },
        { id: 'ref-1', label: 'Reference 1' },
        { id: 'ref-2', label: 'Reference 2' },
        { id: 'ref-3', label: 'Reference 3' },
      ],
      sources: [{ id: 'video-output', label: 'Video' }],
    },
  },
  {
    kind: NODE_KINDS.MERGE_VIDEOS,
    title: 'Merge Videos',
    shortTitle: 'Merge Videos',
    description: 'Ghép tối đa 5 video theo thứ tự các input handle.',
    accent: '#18c878',
    category: 'Videos',
    handles: {
      targets: [
        { id: 'video-1', label: 'Video 1' },
        { id: 'video-2', label: 'Video 2' },
        { id: 'video-3', label: 'Video 3' },
        { id: 'video-4', label: 'Video 4' },
        { id: 'video-5', label: 'Video 5' },
      ],
      sources: [{ id: 'merged-video', label: 'Merged video' }],
    },
  },
];

export const NODE_LIBRARY_BY_KIND = Object.fromEntries(
  NODE_LIBRARY.map((node) => [node.kind, node]),
);

function createBaseData(kind) {
  const definition = NODE_LIBRARY_BY_KIND[kind];
  return {
    kind,
    title: definition.title,
    shortTitle: definition.shortTitle,
    description: definition.description,
    accent: definition.accent,
    apiKey: '',
    prompt: '',
    model: '',
    status: 'idle',
    error: '',
    overview: 'Chưa chạy node này.',
    outputs: {
      items: [],
      text: '',
      meta: {},
      updatedAt: null,
    },
    uploadedAsset: null,
    turns: [],
    noteText: '',
    detailsOpen: false,
    settings: {},
  };
}

export function createDefaultNodeData(kind) {
  switch (kind) {
    case NODE_KINDS.UPLOAD:
      return {
        ...createBaseData(kind),
        overview: 'Upload ảnh hoặc video local để dùng cho các node phía sau.',
      };
    case NODE_KINDS.NOTE:
      return {
        ...createBaseData(kind),
        overview: 'Node ghi chú để bạn note nhanh trong canvas.',
        noteText: 'Ghi chu nhanh cho workflow cua ban...',
      };
    case NODE_KINDS.IMAGE_GENERATION:
      return {
        ...createBaseData(kind),
        prompt: 'A cinematic portrait of a futuristic artisan workshop with warm copper light.',
        model: GEMINI_IMAGE_MODELS[0],
        overview: 'Gemini sẽ tạo ảnh ngay trên node và kèm tóm tắt ngắn.',
        settings: {
          aspectRatio: '16:9',
          imageSize: '2K',
        },
      };
    case NODE_KINDS.IMAGE_EDITING:
      return {
        ...createBaseData(kind),
        prompt: 'Preserve composition but add dramatic golden-hour lighting and richer texture.',
        model: GEMINI_IMAGE_MODELS[0],
        overview: 'Node này cần ít nhất một ảnh từ upload hoặc image node khác.',
        settings: {
          aspectRatio: '16:9',
          imageSize: '2K',
        },
      };
    case NODE_KINDS.MULTI_TURN_IMAGE_EDITING:
      return {
        ...createBaseData(kind),
        prompt: 'Turn this into a premium campaign shot with clean background separation.',
        model: GEMINI_IMAGE_MODELS[0],
        overview: 'Mỗi lần Run sẽ thêm một lượt edit mới vào history của node.',
        settings: {
          aspectRatio: '16:9',
          imageSize: '2K',
        },
      };
    case NODE_KINDS.IMAGEN_GENERATION:
      return {
        ...createBaseData(kind),
        prompt: 'A polished product hero shot of a matte black smartwatch on sandstone.',
        model: IMAGEN_MODELS[0],
        overview: 'Imagen phù hợp khi bạn muốn nhiều output ảnh cùng lúc.',
        settings: {
          aspectRatio: '1:1',
          imageSize: '1K',
          numberOfImages: 2,
          personGeneration: 'allow_adult',
        },
      };
    case NODE_KINDS.TEXT_TO_VIDEO:
      return {
        ...createBaseData(kind),
        prompt: 'A calm drone move through a rain-washed neon alley at dawn, cinematic realism.',
        model: VIDEO_MODELS[0],
        overview: 'Video generation sẽ chạy async và node sẽ hiển thị progress chờ.',
        settings: {
          aspectRatio: '16:9',
          resolution: '720p',
          durationSeconds: 8,
          personGeneration: 'allow_all',
        },
      };
    case NODE_KINDS.IMAGE_TO_VIDEO:
      return {
        ...createBaseData(kind),
        prompt: 'Animate the subject with subtle camera push-in and realistic cloth motion.',
        model: VIDEO_MODELS[0],
        overview: 'Node này cần ít nhất một ảnh đầu vào ở handle Primary image.',
        settings: {
          aspectRatio: '16:9',
          resolution: '720p',
          durationSeconds: 8,
          personGeneration: 'allow_adult',
        },
      };
    case NODE_KINDS.MERGE_VIDEOS:
      return {
        ...createBaseData(kind),
        overview: 'Noi toi da 5 video vao node nay de ghep theo thu tu Video 1 -> Video 5.',
        settings: {
          mergeApiBaseUrl: 'http://localhost:3000',
        },
      };
    default:
      return createBaseData(kind);
  }
}

export function createWorkflowNode(kind, position, overrides = {}) {
  const data = createDefaultNodeData(kind);

  return {
    id: overrides.id ?? `node-${crypto.randomUUID()}`,
    type: 'workflowNode',
    position,
    data: {
      ...data,
      ...overrides.data,
    },
  };
}
