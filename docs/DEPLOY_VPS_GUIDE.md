# 🚀 Hướng dẫn Deploy lên VPS (Production)

Hướng dẫn này giúp bạn deploy hệ thống Trình Chiếu Tương Tác lên VPS để nhiều giáo viên có thể sử dụng đồng thời với mã phòng riêng biệt.

## 📋 Yêu cầu hệ thống

- **VPS**: Ubuntu 20.04+ / CentOS 7+ (khuyến nghị 2GB RAM, 1 vCPU)
- **Node.js**: v18.x hoặc mới hơn
- **Domain**: Có domain trỏ đến VPS (ví dụ: `baigiang.yourschool.edu.vn`)
- **SSL**: Let's Encrypt (miễn phí)

## 🔧 Bước 1: Cài đặt môi trường trên VPS

```bash
# Cập nhật hệ thống
sudo apt update && sudo apt upgrade -y

# Cài Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Cài PM2 (Process Manager)
sudo npm install -g pm2

# Cài Nginx (Reverse Proxy)
sudo apt install -y nginx

# Cài Git
sudo apt install -y git
```

## 📥 Bước 2: Clone và cài đặt ứng dụng

```bash
# Tạo thư mục
cd /var/www
sudo mkdir baigiang
sudo chown $USER:$USER baigiang
cd baigiang

# Clone hoặc upload code
git clone https://your-git-repo.git .
# Hoặc scp/rsync từ máy local

# Cài dependencies
npm install --production

# Copy file cấu hình
cp data/TKGiaoVien.xlsx data/TKGiaoVien.xlsx.backup
```

## ⚙️ Bước 3: Cấu hình PM2

Tạo file `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'baigiang',
    script: 'server.js',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: '/var/log/pm2/baigiang-error.log',
    out_file: '/var/log/pm2/baigiang-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    max_memory_restart: '500M'
  }]
};
```

Khởi động với PM2:

```bash
# Tạo thư mục log
sudo mkdir -p /var/log/pm2
sudo chown $USER:$USER /var/log/pm2

# Khởi động
pm2 start ecosystem.config.js

# Lưu cấu hình để tự khởi động
pm2 save
pm2 startup

# Kiểm tra trạng thái
pm2 status
pm2 logs baigiang
```

## 🌐 Bước 4: Cấu hình Nginx + SSL

### 4.1 Cấu hình Nginx

Tạo file `/etc/nginx/sites-available/baigiang`:

```nginx
server {
    listen 80;
    server_name baigiang.yourschool.edu.vn;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name baigiang.yourschool.edu.vn;

    # SSL certificates (sẽ được cấu hình bởi Certbot)
    ssl_certificate /etc/letsencrypt/live/baigiang.yourschool.edu.vn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/baigiang.yourschool.edu.vn/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml;

    # Proxy to Node.js
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }

    # Socket.IO
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400;
    }

    # Static files cache
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        proxy_pass http://127.0.0.1:3000;
        expires 7d;
        add_header Cache-Control "public, immutable";
    }
}
```

Kích hoạt cấu hình:

```bash
sudo ln -s /etc/nginx/sites-available/baigiang /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 4.2 Cài SSL với Let's Encrypt

```bash
# Cài Certbot
sudo apt install -y certbot python3-certbot-nginx

# Cấp SSL certificate
sudo certbot --nginx -d baigiang.yourschool.edu.vn

# Tự động gia hạn
sudo certbot renew --dry-run
```

## 🔐 Bước 5: Bảo mật

### 5.1 Cấu hình Firewall

```bash
# Cho phép SSH, HTTP, HTTPS
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

### 5.2 Bảo vệ file nhạy cảm

```bash
# Đặt quyền cho file Excel
chmod 600 /var/www/baigiang/data/TKGiaoVien.xlsx
chmod 600 /var/www/baigiang/data/danhsachhocsinh.xlsx

# Đảm bảo thư mục data được bảo vệ
chmod 700 /var/www/baigiang/data
```

## 📱 Hướng dẫn sử dụng Multi-Room

### Cho Giáo viên:

1. Truy cập `https://baigiang.yourschool.edu.vn/lessons.html`
2. Đăng nhập bằng tài khoản từ file `TKGiaoVien.xlsx`
3. Sau khi đăng nhập, hệ thống sẽ tạo **Mã phòng** riêng (VD: `ABC123`)
4. Chia sẻ mã phòng này cho học sinh
5. Mỗi giáo viên có mã phòng riêng biệt, không ảnh hưởng lẫn nhau

### Cho Học sinh:

1. Truy cập `https://baigiang.yourschool.edu.vn/student`
2. Nhập **Mã phòng** mà giáo viên cung cấp
3. Đăng nhập bằng tên và lớp
4. Bắt đầu học!

## 📊 Monitoring & Logs

```bash
# Xem trạng thái
pm2 status

# Xem logs real-time
pm2 logs baigiang

# Xem thống kê
pm2 monit

# Restart khi cần
pm2 restart baigiang

# Xem các phòng đang hoạt động
curl -s http://localhost:3000/api/rooms | jq
```

## 🔄 Cập nhật code

```bash
cd /var/www/baigiang

# Pull code mới
git pull

# Cài dependencies nếu có thay đổi
npm install --production

# Restart
pm2 restart baigiang
```

## ⚡ Tối ưu hiệu năng (Optional)

### Tăng giới hạn kết nối

Thêm vào `/etc/sysctl.conf`:

```
net.core.somaxconn = 65535
net.ipv4.tcp_max_syn_backlog = 65535
```

Áp dụng:

```bash
sudo sysctl -p
```

### Cấu hình Node.js

Thêm vào PM2 config:

```javascript
env: {
  NODE_ENV: 'production',
  PORT: 3000,
  UV_THREADPOOL_SIZE: 4
}
```

## 🆘 Troubleshooting

### Server không khởi động

```bash
# Kiểm tra port đang dùng
sudo netstat -tlpn | grep 3000

# Kiểm tra logs
pm2 logs baigiang --lines 100
```

### WebSocket không kết nối

- Kiểm tra Nginx có cấu hình `Upgrade` header
- Kiểm tra firewall không chặn WebSocket

### SSL không hoạt động

```bash
# Kiểm tra certificate
sudo certbot certificates

# Renew thủ công
sudo certbot renew --force-renewal
```

---

## 📞 Liên hệ hỗ trợ

Nếu gặp vấn đề, vui lòng tạo issue hoặc liên hệ admin.

**Chúc triển khai thành công! 🎉**
