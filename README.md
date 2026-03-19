# Gemini Media Flow Studio

Web app node-based theo phong cách n8n để build pipeline AI media với Gemini API.

## Tính năng chính

- Canvas workflow bằng React Flow với custom node cho image và video.
- Mỗi node có API key riêng, prompt riêng, model riêng.
- Các node:
  - Upload Media
  - Image Generation
  - Image Editing
  - Multi-turn Image Editing
  - Generate Images using Imagen
  - Text to Video
  - Image to Video
- Preview ảnh/video ngay trên node.
- Download asset đã tạo.
- Video generation chạy async và có loading state trong lúc polling.
- Autosave layout/config bằng localStorage.

## Chạy local

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend proxy: `http://localhost:8787`

## Cách dùng nhanh

1. Thêm hoặc dùng sẵn node trong demo flow.
2. Nhập API key Gemini vào từng node cần chạy.
3. Upload ảnh/video ở node `Upload Media` nếu downstream node cần input file.
4. Chọn model, sửa prompt và config.
5. Bấm `Run node` hoặc `Run full flow`.

## Ghi chú kỹ thuật

- API key không gọi trực tiếp từ frontend; app dùng server proxy Express.
- Video output được lưu vào `server/generated/` để preview và download ổn định.
- `Image Editing` cần input image thực.
- `Multi-turn Image Editing` dùng seed image ở lượt đầu, sau đó có thể tiếp tục từ output gần nhất của chính node.
- Các tính năng `reference images` và `last frame` trong video node được chặn nhẹ theo model để tránh gọi sai capability.
