# brendontran667-cmyk.github.io

Repo công khai nhỏ, chỉ có 2 việc:

1. **Chuyển hướng link cũ** `https://brendontran667-cmyk.github.io/smart-cam-ar/...` sang link mới `https://smartcamar-9397e.web.app/...` (giữ đường dẫn và ?join=, ?post=...), đồng thời mang dữ liệu đăng nhập trên máy từ link cũ sang link mới.
2. **Tin tức**: GitHub Action `news.yml` mỗi giờ lấy RSS và ghi `news.json` lên nhánh `news-data`; web Smart Cam đọc file đó qua raw.githubusercontent.com.

Mã nguồn chính của Smart Cam nằm ở repo riêng tư `smart-cam-ar`. Bản gốc của các file ở đây: `tools/pages-redirect/` trong repo đó.
