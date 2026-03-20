import cors from 'cors';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const generatedDir = path.join(__dirname, 'generated');

await fs.mkdir(generatedDir, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use('/api/assets', express.static(generatedDir));

const mimeExtensions = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

function extensionFromMime(mimeType = '') {
  return mimeExtensions[mimeType] ?? (mimeType.startsWith('image/') ? 'png' : 'bin');
}

function ensureApiKey(apiKey) {
  if (!apiKey?.trim()) {
    throw new Error('Node này cần API key Gemini riêng trước khi chạy.');
  }
}

function parseDataUrl(dataUrl) {
  const match = /^data:(.+);base64,(.+)$/s.exec(dataUrl ?? '');
  if (!match) {
    throw new Error('Media input không hợp lệ.');
  }

  return {
    mimeType: match[1],
    base64: match[2],
  };
}

async function assetFromClient(asset) {
  if (asset?.dataUrl) {
    const parsed = parseDataUrl(asset.dataUrl);
    return {
      ...asset,
      mimeType: asset.mimeType ?? parsed.mimeType,
      base64: parsed.base64,
    };
  }

  if (asset?.assetId) {
    const assetPath = path.join(generatedDir, asset.assetId);
    const fileBuffer = await fs.readFile(assetPath);
    return {
      ...asset,
      base64: fileBuffer.toString('base64'),
    };
  }

  throw new Error('Không đọc được asset đầu vào.');
}

async function hydrateInputAssets(inputAssets = {}) {
  const assetsByHandle = {};

  for (const [handle, assets] of Object.entries(inputAssets.assetsByHandle ?? {})) {
    assetsByHandle[handle] = [];
    for (const asset of assets) {
      assetsByHandle[handle].push(await assetFromClient(asset));
    }
  }

  return {
    assetsByHandle,
    allAssets: Object.values(assetsByHandle).flat(),
  };
}

async function saveBinaryAsset({ base64, mimeType, prefix }) {
  const ext = extensionFromMime(mimeType);
  const fileName = `${prefix}-${crypto.randomUUID()}.${ext}`;
  const filePath = path.join(generatedDir, fileName);
  await fs.writeFile(filePath, Buffer.from(base64, 'base64'));

  return {
    assetId: fileName,
    kind: mimeType.startsWith('video/') ? 'video' : 'image',
    mimeType,
    name: fileName,
    url: `/api/assets/${fileName}`,
  };
}

function createAi(apiKey) {
  return new GoogleGenAI({ apiKey });
}

function createInlinePart(asset) {
  return {
    inlineData: {
      mimeType: asset.mimeType,
      data: asset.base64,
    },
  };
}

function extractContentParts(response) {
  const candidates = response.candidates ?? [];
  const parts = candidates.flatMap((candidate) => candidate.content?.parts ?? []);
  const text = parts
    .filter((part) => part.text)
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join('\n\n');
  const inlineImages = parts
    .filter((part) => part.inlineData?.data)
    .map((part) => ({
      mimeType: part.inlineData.mimeType ?? 'image/png',
      base64: part.inlineData.data,
    }));

  return {
    text,
    inlineImages,
  };
}

function validateVideoSettings(kind, model, settings, hydratedAssets) {
  if (model.startsWith('veo-2.0') && settings.resolution && settings.resolution !== '720p') {
    throw new Error('Veo 2 chỉ ổn định với 720p trong UI này.');
  }

  if (settings.resolution === '1080p' && Number(settings.durationSeconds) !== 8) {
    throw new Error('1080p cần duration 8 giây theo khuyến nghị của Google.');
  }

  if (kind === 'text-to-video') {
    const hasReferences = ['ref-1', 'ref-2', 'ref-3'].some(
      (handle) => (hydratedAssets.assetsByHandle[handle] ?? []).length > 0,
    );

    if (hasReferences && !model.startsWith('veo-3.1')) {
      throw new Error('Reference images cho text-to-video hiện nên dùng Veo 3.1.');
    }
  }

  if (kind === 'image-to-video') {
    const primaryImage = hydratedAssets.assetsByHandle.image?.[0];
    if (!primaryImage) {
      throw new Error('Image-to-video cần ảnh đầu vào ở handle Primary image.');
    }

    const hasReferences = ['ref-1', 'ref-2', 'ref-3'].some(
      (handle) => (hydratedAssets.assetsByHandle[handle] ?? []).length > 0,
    );
    if (hasReferences && !model.startsWith('veo-3.1')) {
      throw new Error('Reference images cho image-to-video hiện nên dùng Veo 3.1.');
    }

    if (hydratedAssets.assetsByHandle['last-frame']?.length && !model.startsWith('veo-3.1')) {
      throw new Error('First/last frame hiện phù hợp với Veo 3.1 trong UI này.');
    }
  }
}

async function runGeminiImageNode({
  apiKey,
  prompt,
  model,
  settings,
  hydratedAssets,
  turns,
  currentOutputs,
  kind,
}) {
  ensureApiKey(apiKey);
  if (!prompt?.trim()) {
    throw new Error('Image node cần prompt trước khi chạy.');
  }

  const ai = createAi(apiKey);
  const parts = [];

  if (kind === 'multi-turn-image-editing' && turns?.length) {
    const turnSummary = turns.map((turn, index) => `${index + 1}. ${turn.prompt}`).join('\n');
    parts.push({
      text: `Continue a multi-turn editing session. Previous edit requests:\n${turnSummary}\n\nCurrent request: ${prompt}`,
    });
  } else {
    parts.push({ text: prompt });
  }

  const upstreamImages = hydratedAssets.allAssets.filter((asset) => asset.kind === 'image');
  const priorGeneratedOutputs = currentOutputs.filter((asset) => asset?.assetId);

  if (kind === 'image-editing' && upstreamImages.length === 0) {
    throw new Error('Image editing node cần ít nhất một image input từ upload hoặc upstream node.');
  }

  if (
    kind === 'multi-turn-image-editing'
    && upstreamImages.length === 0
    && priorGeneratedOutputs.length === 0
    && turns.length === 0
  ) {
    throw new Error('Multi-turn image editing cần ảnh seed ở lần chạy đầu tiên.');
  }

  for (const asset of upstreamImages) {
    parts.push(createInlinePart(asset));
  }

  if (kind === 'multi-turn-image-editing' && !upstreamImages.length) {
    for (const priorAsset of priorGeneratedOutputs.slice(0, 1)) {
      const hydratedPrior = await assetFromClient(priorAsset);
      parts.push(createInlinePart(hydratedPrior));
    }
  }

  const response = await ai.models.generateContent({
    model,
    contents: parts,
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: {
        aspectRatio: settings.aspectRatio,
        imageSize: settings.imageSize && settings.imageSize !== 'auto' ? settings.imageSize : undefined,
      },
    },
  });

  const { text, inlineImages } = extractContentParts(response);
  const savedImages = await Promise.all(
    inlineImages.map((image, index) =>
      saveBinaryAsset({
        base64: image.base64,
        mimeType: image.mimeType,
        prefix: `${kind}-${index + 1}`,
      }),
    ),
  );

  return {
    overview: text || `Generated ${savedImages.length} image asset(s) with ${model}.`,
    turnSummary: text || `Applied edit request: ${prompt}`,
    outputs: {
      items: savedImages,
      text,
      meta: {
        model,
        aspectRatio: settings.aspectRatio,
        imageSize: settings.imageSize,
        outputCount: savedImages.length,
      },
    },
  };
}

async function runImagenNode({ apiKey, prompt, model, settings }) {
  ensureApiKey(apiKey);
  if (!prompt?.trim()) {
    throw new Error('Imagen node cần prompt trước khi chạy.');
  }

  const ai = createAi(apiKey);
  const response = await ai.models.generateImages({
    model,
    prompt,
    config: {
      numberOfImages: Number(settings.numberOfImages) || 1,
      aspectRatio: settings.aspectRatio,
      imageSize: settings.imageSize,
      personGeneration: settings.personGeneration,
    },
  });

  const generatedImages = response.generatedImages ?? [];
  const savedImages = await Promise.all(
    generatedImages.map((entry, index) =>
      saveBinaryAsset({
        base64: entry.image?.imageBytes,
        mimeType: 'image/png',
        prefix: `imagen-${index + 1}`,
      }),
    ),
  );

  return {
    overview: `Imagen tạo ${savedImages.length} ảnh với ${model}.`,
    outputs: {
      items: savedImages,
      text: '',
      meta: {
        model,
        aspectRatio: settings.aspectRatio,
        imageSize: settings.imageSize,
        numberOfImages: Number(settings.numberOfImages) || 1,
      },
    },
  };
}

async function pollOperation(ai, operation) {
  let currentOperation = operation;

  while (!currentOperation.done) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    currentOperation = await ai.operations.getVideosOperation({
      operation: currentOperation,
    });
  }

  if (currentOperation.error) {
    throw new Error(currentOperation.error.message ?? 'Video generation failed.');
  }

  return currentOperation;
}

async function saveDownloadedVideo(ai, videoFile, prefix) {
  const mimeType = videoFile.mimeType ?? 'video/mp4';
  const fileName = `${prefix}-${crypto.randomUUID()}.${extensionFromMime(mimeType)}`;
  const filePath = path.join(generatedDir, fileName);

  await ai.files.download({
    file: videoFile,
    downloadPath: filePath,
  });

  return {
    assetId: fileName,
    kind: 'video',
    mimeType,
    name: fileName,
    url: `/api/assets/${fileName}`,
  };
}

function buildReferenceImages(hydratedAssets) {
  return ['ref-1', 'ref-2', 'ref-3']
    .flatMap((handle) => hydratedAssets.assetsByHandle[handle] ?? [])
    .filter((asset) => asset.kind === 'image')
    .map((asset) => ({
      referenceType: 'asset',
      image: {
        imageBytes: asset.base64,
        mimeType: asset.mimeType,
      },
    }));
}

function normalizeMergeApiBaseUrl(value = '') {
  const raw =
    value?.trim()
    || process.env.MERGE_VIDEO_API_BASE_URL?.trim()
    || 'http://localhost:3000';

  return raw.replace(/\/api\/videos\/merge\/?$/i, '').replace(/\/+$/, '');
}

function collectOrderedMergeVideos(hydratedAssets) {
  const orderedHandles = ['video-1', 'video-2', 'video-3', 'video-4', 'video-5'];
  const orderedVideos = [];

  for (const handle of orderedHandles) {
    const assets = hydratedAssets.assetsByHandle[handle] ?? [];
    for (const asset of assets) {
      if (asset.kind !== 'video') {
        throw new Error(`Merge Videos chi nhan video o input ${handle}.`);
      }

      orderedVideos.push(asset);
    }
  }

  if (orderedVideos.length < 2) {
    throw new Error('Merge Videos can it nhat 2 video dau vao.');
  }

  if (orderedVideos.length > 5) {
    throw new Error('Merge Videos chi ho tro toi da 5 video.');
  }

  return orderedVideos;
}

async function runMergeVideosNode({ settings, hydratedAssets }) {
  const mergeApiBaseUrl = normalizeMergeApiBaseUrl(settings.mergeApiBaseUrl);
  const orderedVideos = collectOrderedMergeVideos(hydratedAssets);
  const formData = new FormData();

  orderedVideos.forEach((asset, index) => {
    const extension = extensionFromMime(asset.mimeType);
    const fileName = asset.name || `video-${index + 1}.${extension}`;
    const blob = new Blob([Buffer.from(asset.base64, 'base64')], {
      type: asset.mimeType || 'video/mp4',
    });

    formData.append('videos', blob, fileName);
  });

  const mergeResponse = await fetch(`${mergeApiBaseUrl}/api/videos/merge`, {
    method: 'POST',
    body: formData,
  });
  const mergeJson = await mergeResponse.json().catch(() => ({}));

  if (!mergeResponse.ok) {
    throw new Error(mergeJson.error ?? 'Khong goi duoc API merge video.');
  }

  if (!mergeJson.videoUrl) {
    throw new Error('API merge video khong tra ve videoUrl.');
  }

  const mergedVideoUrl = new URL(mergeJson.videoUrl, `${mergeApiBaseUrl}/`).toString();
  const mergedVideoResponse = await fetch(mergedVideoUrl);

  if (!mergedVideoResponse.ok) {
    throw new Error('Khong tai duoc video da ghep tu merge API.');
  }

  const mimeType = mergedVideoResponse.headers.get('content-type')?.split(';')[0] || 'video/mp4';
  const arrayBuffer = await mergedVideoResponse.arrayBuffer();
  const savedVideo = await saveBinaryAsset({
    base64: Buffer.from(arrayBuffer).toString('base64'),
    mimeType,
    prefix: 'merge-videos',
  });

  return {
    overview: `Da ghep ${orderedVideos.length} video theo thu tu Video 1 -> Video ${orderedVideos.length}.`,
    outputs: {
      items: [savedVideo],
      text: '',
      meta: {
        mergeApiBaseUrl,
        sourceCount: orderedVideos.length,
        order: orderedVideos.map((asset) => asset.name),
      },
    },
  };
}

async function runVideoNode({ apiKey, prompt, model, settings, hydratedAssets, kind }) {
  ensureApiKey(apiKey);
  if (!prompt?.trim()) {
    throw new Error('Video node cần prompt trước khi chạy.');
  }

  validateVideoSettings(kind, model, settings, hydratedAssets);

  const ai = createAi(apiKey);
  const config = {
    aspectRatio: settings.aspectRatio,
    durationSeconds: Number(settings.durationSeconds),
    personGeneration: settings.personGeneration,
  };

  if (!model.startsWith('veo-2.0') && settings.resolution) {
    config.resolution = settings.resolution;
  }

  const referenceImages = buildReferenceImages(hydratedAssets);
  if (referenceImages.length) {
    config.referenceImages = referenceImages;
  }

  let operation;

  if (kind === 'text-to-video') {
    operation = await ai.models.generateVideos({
      model,
      prompt,
      config,
    });
  } else {
    const primaryImage = hydratedAssets.assetsByHandle.image?.[0];
    const lastFrame = hydratedAssets.assetsByHandle['last-frame']?.[0];

    operation = await ai.models.generateVideos({
      model,
      prompt,
      image: {
        imageBytes: primaryImage.base64,
        mimeType: primaryImage.mimeType,
      },
      config: {
        ...config,
        lastFrame: lastFrame
          ? {
              imageBytes: lastFrame.base64,
              mimeType: lastFrame.mimeType,
            }
          : undefined,
      },
    });
  }

  const completed = await pollOperation(ai, operation);
  const generatedVideo = completed.response?.generatedVideos?.[0]?.video;
  if (!generatedVideo) {
    throw new Error('Gemini không trả về video output.');
  }

  const savedVideo = await saveDownloadedVideo(ai, generatedVideo, kind);

  return {
    overview: `Video generation hoàn tất bằng ${model}.`,
    outputs: {
      items: [savedVideo],
      text: '',
      meta: {
        model,
        aspectRatio: settings.aspectRatio,
        resolution: settings.resolution,
        durationSeconds: Number(settings.durationSeconds),
      },
    },
  };
}

app.get('/api/health', (_, res) => {
  res.json({ ok: true });
});

app.post('/api/run-node', async (req, res) => {
  try {
    const {
      kind,
      apiKey,
      prompt,
      model,
      settings = {},
      inputAssets = {},
      turns = [],
      currentOutputs = [],
    } = req.body ?? {};

    const hydratedAssets = await hydrateInputAssets(inputAssets);
    let result;

    if (
      kind === 'image-generation'
      || kind === 'image-editing'
      || kind === 'multi-turn-image-editing'
    ) {
      result = await runGeminiImageNode({
        apiKey,
        prompt,
        model,
        settings,
        hydratedAssets,
        turns,
        currentOutputs,
        kind,
      });
    } else if (kind === 'imagen-generation') {
      result = await runImagenNode({
        apiKey,
        prompt,
        model,
        settings,
      });
    } else if (kind === 'text-to-video' || kind === 'image-to-video') {
      result = await runVideoNode({
        apiKey,
        prompt,
        model,
        settings,
        hydratedAssets,
        kind,
      });
    } else if (kind === 'merge-videos') {
      result = await runMergeVideosNode({
        settings,
        hydratedAssets,
      });
    } else {
      throw new Error('Node type không được hỗ trợ.');
    }

    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error.message ?? 'Unexpected server error.',
    });
  }
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => {
  console.log(`Gemini Media Flow server listening on http://localhost:${port}`);
});
