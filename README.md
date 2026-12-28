# Project App Planning

Planning dùng để lên lịch công việc, ghi chú theo ngày, theo dõi mục tiêu và chi tiêu. Hai workspace dùng chung lockfile tại thư mục gốc. Next.js phục vụ giao diện, còn NestJS xử lý các request dưới `/api` trong cùng deployment.

| Thư mục | Vai trò |
| --- | --- |
| `my-next-app` | Next.js và điểm vào HTTP tại `pages/api/[[...path]].ts` |
| `my-next-app-be/my-nest-project` | Các module, API và nghiệp vụ NestJS |

## Chạy trên máy

Sử dụng Node.js 22.13 trở lên trong dòng 22.x. Tạo `my-next-app/.env.local` trên máy của bạn, điền `MONGO_URI`, `JWT_SECRET` và các biến Google OAuth ở bên dưới. Các biến này chỉ dùng ở server.

```sh
npm ci
npm run dev
```

Mở `http://localhost:3000`. Có thể kiểm tra API tại `http://localhost:3000/api/health`. `npm run dev` biên dịch NestJS trước khi khởi động Next.js. Khởi động lại sau khi sửa source NestJS để biên dịch lại.

```sh
npm run build
npm start
npm run lint
npm run typecheck
npm test
npm run test:e2e -w my-nest-project
```

Có thể chạy Nest riêng để gỡ lỗi bằng `npm run dev:api`. Ở chế độ này, cấu hình nằm trong `.env` của workspace backend và cổng mặc định là `3001`.

## Nhóm mặc định và mục tiêu

- Trong **Hôm nay → Lập kế hoạch**, chọn một nhóm và bấm **Đặt làm mặc định**. Nếu chưa chọn, ứng dụng nhận diện nhóm tên `Default`, `Defaul` hoặc `Mặc định`. Mở Hôm nay hoặc Tổng quan sẽ tự điền lịch trống của ngày hiện tại theo giờ Việt Nam. Sau khi đã tự điền, nếu bạn xóa hết việc thì nhóm sẽ không tự thêm lại trong cùng ngày. Bạn vẫn có thể áp dụng nhóm thủ công.
- Trong **Mục tiêu**, chọn năm, rồi thêm mục vào **Kế hoạch đầu năm** hoặc **Bổ sung trong năm**. Với dữ liệu cũ, mục được tạo trước hoặc trong tháng Một của năm bắt đầu được xếp vào kế hoạch đầu năm. Có thể đổi nhóm khi sửa mục tiêu chưa khóa.
- Các mốc là chỉ tiêu lũy kế. Ví dụ, khi đạt 45 triệu đồng với hai mốc 30 và 60 triệu đồng, mốc thứ nhất hoàn thành và mốc thứ hai đạt 50%. Tiến độ chung là trung bình phần trăm của từng mục tiêu, giới hạn từ 0% đến 100% mỗi mục. Từng thẻ vẫn hiển thị phần vượt chỉ tiêu.
- **Ghi nhận** áp dụng cộng, trừ, nhân hoặc chia theo thứ tự lưu. Với VNĐ, kết quả nhân và chia làm tròn đến đồng. Các đơn vị khác giữ tối đa 6 chữ số thập phân cho hai phép tính này. Xóa một lần ghi nhận sẽ tính lại các phép tính sau đó. Mục tiêu đã hoàn thành được khóa.

## Đăng nhập Google

Tạo OAuth client loại **Web application** trong Google Cloud Console. Thêm `http://localhost:3000/api/auth/google/callback` vào **Authorized redirect URIs** và dùng đúng URL đó cho `GOOGLE_REDIRECT_URI`. Điền client ID và client secret vào `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. Nếu ứng dụng đang ở chế độ Testing, thêm các tài khoản dùng thử vào danh sách Test users. [Hướng dẫn Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

Mở ứng dụng bằng đúng tên miền trong callback. Người dùng mới được tạo hồ sơ khi đăng nhập Google lần đầu. Hồ sơ cũ giữ nguyên ID và dữ liệu nếu email xác minh trùng và được Google quản lý, chẳng hạn Gmail hoặc Google Workspace. Khi Google không xác định được quyền sở hữu email bên thứ ba, quản trị viên cần hỗ trợ liên kết hồ sơ cũ sau khi xác minh người dùng. Các phiên được cấp trước khi chuyển sang Google cần đăng nhập lại.

## Đăng nhập cá nhân hóa bằng Passkey

Đăng nhập với Google, mở **Hồ sơ → Bảo mật** và chọn **Thêm khóa đăng nhập**. Có thể đặt tên để dễ nhận biết từng khóa. Sau khi đăng xuất, chọn **Đăng nhập cá nhân hóa**. Trình duyệt sẽ cho chọn tài khoản nếu có nhiều khóa. Thiết bị quyết định dùng PIN, vân tay, nhận diện khuôn mặt hay khóa bảo mật. Planning không nhận mật khẩu máy, PIN hay dữ liệu sinh trắc học.

- Dùng đúng địa chỉ của `GOOGLE_REDIRECT_URI`. Máy chủ lấy origin và tên miền WebAuthn (RP ID) từ URL này. Ví dụ, khi callback là `http://localhost:3000/api/auth/google/callback`, mở `http://localhost:3000`. Khi thử trên điện thoại, dùng tên miền HTTPS ổn định đã cấu hình. Khóa tạo cho localhost không dùng được trên tên miền production.
- MongoDB lưu khóa công khai trong `passkeys` và yêu cầu xác thực dùng một lần trong `passkeychallenges`. Cần cho phép tạo chỉ mục duy nhất trên `credentialId` và chỉ mục TTL trên `expiresAt`. Yêu cầu hết hạn sau 3 phút. Không cần biến môi trường mới hay chuyển dữ liệu tài khoản cũ.
- Việc thêm và thu hồi khóa yêu cầu phiên đăng nhập trong 5 phút gần nhất cùng cookie HttpOnly trên trình duyệt đó. Nếu được yêu cầu đăng nhập lại, chọn đúng tài khoản và thực hiện lại thao tác trong Hồ sơ.
- Phiên đăng nhập bằng Google hoặc Passkey có hiệu lực 3 ngày (72 giờ) kể từ lúc đăng nhập. Các phiên đã cấp trước khi thay đổi thời hạn vẫn giữ thời điểm hết hạn ban đầu.
- Nếu mất thiết bị, đăng nhập qua Google và chọn **Thu hồi** ở khóa tương ứng. Thao tác này ngăn lần đăng nhập tiếp theo bằng khóa đó, kể cả bản đồng bộ trên thiết bị khác. Phiên JWT đã cấp vẫn có hiệu lực đến khi hết hạn. Có thể xóa khóa đã thu hồi trong trình quản lý mật khẩu của thiết bị.

## Deploy trên Vercel

1. Đưa toàn bộ source, gồm hai thư mục ứng dụng và `package-lock.json` ở gốc, vào **một Git repository** tại thư mục chứa README này. Git bỏ qua toàn bộ tệp môi trường, kể cả `.env.example`, và thư mục `release/`.
2. Import repository vào một Vercel Project. Chọn Framework Preset **Next.js**, Root Directory **`my-next-app`** và Node.js **22.x**. Cho phép sử dụng file ngoài Root Directory để Vercel thấy workspace NestJS và lockfile gốc. [Vercel Monorepos](https://vercel.com/docs/monorepos/monorepo-faq).
3. Thêm `MONGO_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `GOOGLE_REDIRECT_URI` cho từng môi trường Vercel sử dụng. Đăng ký chính xác `https://<domain>/api/auth/google/callback` trong Google Cloud Console. Dùng miền preview cố định nếu cần thử Google trên Preview. Nếu dùng PayOS, đặt `FRONTEND_URL` thành URL công khai của môi trường đó. Nếu muốn dùng dữ liệu Planning hiện có trên Production, trỏ `MONGO_URI` đến đúng database hiện có sau khi kiểm tra Preview với database thử nghiệm.
4. Deploy Preview rồi kiểm tra `/api/health`, đăng nhập Google và đọc/ghi dữ liệu trên database thử nghiệm. Khi bật PayOS, cấu hình URL webhook thành `https://<domain>/api/room/fines/webhook/payos`. Kiểm tra cài đặt Deployment Protection nếu Vercel chặn kết nối từ PayOS.

`my-next-app/vercel.json` dùng `npm ci --include=dev` để cài dependency và công cụ build từ lockfile gốc. Next.js biên dịch sau NestJS và đóng gói mã NestJS vào Function xử lý API. [Next.js API Routes](https://nextjs.org/docs/pages/building-your-application/routing/api-routes).

## Chuẩn bị chuyển PostgreSQL

Database hiện dùng MongoDB. Khi chuyển sang PostgreSQL, giữ URL và định dạng phản hồi của API để giao diện tiếp tục hoạt động. Thay Mongoose trong các module bằng lớp truy cập PostgreSQL, tạo migration cho bảng và khóa ngoại, rồi chạy thử chuyển dữ liệu trên môi trường riêng. Chuẩn hóa tiền và múi giờ trước khi đối chiếu dữ liệu. Với Vercel Functions, dùng kết nối có pooling cho runtime và chạy migration bằng một tác vụ riêng trước khi chuyển traffic. [Vercel Connection Pooling](https://vercel.com/kb/guide/connection-pooling-with-functions).
