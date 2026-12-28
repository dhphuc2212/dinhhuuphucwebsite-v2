export function handleStaticPages(pathname) {
  if (pathname === "/privacy") {
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Chính sách quyền riêng tư (Privacy Policy) — Đinh Hữu Phúc</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b0f14; color: #f8fafc; line-height: 1.68; margin: 0; padding: 32px 16px; }
    .card { max-width: 820px; margin: 0 auto; background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: clamp(20px, 4vw, 36px); }
    h1 { font-size: 1.6rem; margin-top: 0; color: #10b981; }
    h2 { font-size: 1.12rem; margin-top: 26px; color: #f8fafc; }
    p, li { color: #cbd5e1; font-size: 0.96rem; }
    li { margin-bottom: 6px; }
    a { color: #34d399; text-decoration: none; font-weight: 500; }
    a:hover { text-decoration: underline; }
    code { background: #1e293b; color: #38bdf8; padding: 2px 6px; border-radius: 6px; font-size: 0.86rem; }
    .meta { font-size: 0.86rem; color: #94a3b8; margin-bottom: 20px; }
    .notice-box { background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 12px; padding: 14px 16px; margin-top: 12px; }
    .foot-links { margin-top: 28px; padding-top: 16px; border-top: 1px solid #1f2937; display: flex; gap: 16px; flex-wrap: wrap; font-size: 0.9rem; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Chính sách quyền riêng tư (Privacy Policy)</h1>
    <div class="meta">Cập nhật lần cuối: 28/12/2026 • Ứng dụng: <strong>dinhhuuphuc.com</strong> (Đinh Hữu Phúc)</div>

    <p>Chính sách này giải thích cách website <strong>dinhhuuphuc.com</strong> truy cập, sử dụng, lưu trữ và bảo vệ dữ liệu của bạn khi bạn chủ động đăng nhập bằng tài khoản Google để sử dụng các tiện ích cá nhân trên trang.</p>

    <h2>1. Dữ liệu tài khoản Google mà ứng dụng truy cập</h2>
    <p>Ứng dụng chỉ yêu cầu các quyền Google tối thiểu phục vụ đúng tính năng bạn kích hoạt:</p>
    <ul>
      <li><strong>Thông tin hồ sơ cơ bản (<code>userinfo.email</code>, <code>userinfo.profile</code>):</strong> dùng để hiển thị tên, ảnh đại diện và tách biệt dữ liệu cá nhân theo đúng tài khoản Google của bạn.</li>
      <li><strong>Google Calendar (<code>calendar.events</code>):</strong> dùng để xem lịch trình theo ngày, tạo/cập nhật sự kiện từ Trợ lý AI và đồng bộ 2 chiều lịch nhắc gia hạn dịch vụ (Subscription) và hạn chứng từ (PO) theo thao tác của bạn.</li>
      <li><strong>Google Tasks (<code>tasks</code>):</strong> dùng để đọc, thêm và đánh dấu hoàn thành các đầu việc hiển thị cùng lịch cá nhân.</li>
      <li><strong>Google Drive — Thư mục riêng ứng dụng (<code>drive.appdata</code>):</strong> chỉ dùng để sao lưu và khôi phục kho mã xác thực 2FA (TOTP) đã được mã hóa bằng Master PIN ngay trên trình duyệt vào thư mục riêng tư của tài khoản Google của bạn. Ứng dụng <strong>không</strong> đọc hay chỉnh sửa bất kỳ tệp nào khác trên Google Drive cá nhân của bạn.</li>
    </ul>

    <h2>2. Cam kết sử dụng hạn chế (Google API Limited Use Policy)</h2>
    <div class="notice-box">
      <p style="margin:0;">
        Việc <strong>dinhhuuphuc.com</strong> sử dụng và truyền tải thông tin nhận được từ Google APIs tuân thủ nghiêm ngặt
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
        bao gồm các yêu cầu về <strong>Limited Use (Sử dụng hạn chế)</strong>.
      </p>
    </div>
    <ul>
      <li>Chúng tôi <strong>không bán</strong>, <strong>không cho thuê</strong>, và <strong>không chia sẻ</strong> dữ liệu Google của bạn cho bên thứ ba hoặc phục vụ quảng cáo.</li>
      <li>Dữ liệu nhận từ Google Workspace APIs (Calendar, Tasks, Drive AppData) <strong>không</strong> được sử dụng để phát triển, cải thiện hay huấn luyện các mô hình AI/ML tổng quát.</li>
      <li>Dữ liệu người dùng tải lên QuickDrop, Second Brain, Lịch sử trò chuyện AI và danh mục Subscription/PO được lưu trữ tập trung trên hệ thống lưu trữ đám mây do quản trị viên vận hành, tách biệt hoàn toàn theo từng email Google đang đăng nhập (không dùng dung lượng Google Drive cá nhân của người dùng).</li>
    </ul>

    <h2>3. Lưu trữ, bảo mật &amp; thời hạn giữ dữ liệu</h2>
    <ul>
      <li><strong>Phiên đăng nhập:</strong> được bảo vệ bằng cookie bảo mật (<code>HttpOnly</code>, <code>Secure</code>, <code>SameSite=Lax</code>). Website không bao giờ biết hoặc lưu mật khẩu Google của bạn.</li>
      <li><strong>Dữ liệu đồng bộ cá nhân:</strong> lịch sử tin nhắn và tệp tin QuickDrop, danh sách ghi chú Second Brain, lịch sử trò chuyện AI và danh mục Subscription/PO được phân tách nghiêm ngặt theo email Google của bạn để đồng bộ xuyên thiết bị và giữ nguyên cho đến khi bạn tự xóa.</li>
      <li><strong>Mã xác thực 2FA:</strong> luôn được mã hóa đầu cuối bằng Master PIN của riêng bạn và đồng bộ trực tiếp vào vùng riêng tư (<code>drive.appdata</code>) trên chính Google Drive cá nhân của bạn.</li>
    </ul>

    <h2>4. Quyền kiểm soát và xóa dữ liệu</h2>
    <ul>
      <li>Bạn có thể xóa từng mục trực tiếp ngay trong ứng dụng (với QuickDrop, thao tác xóa sẽ xóa vĩnh viễn đồng thời tin nhắn và tệp gốc khỏi kho lưu trữ).</li>
      <li>Bạn có thể nhấn <strong>"Đăng xuất"</strong> trên website bất cứ lúc nào hoặc thu hồi toàn bộ quyền truy cập của ứng dụng tại <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>.</li>
      <li>Nếu muốn yêu cầu xóa toàn bộ dữ liệu tài khoản đã lưu trên hệ thống, vui lòng gửi email tới <a href="mailto:dhphuc2212@dinhhuuphuc.com">dhphuc2212@dinhhuuphuc.com</a>.</li>
    </ul>

    <h2>5. Thông tin liên hệ</h2>
    <p>Chủ sở hữu ứng dụng: <strong>Đinh Hữu Phúc</strong> • Email: <a href="mailto:dhphuc2212@dinhhuuphuc.com">dhphuc2212@dinhhuuphuc.com</a> hoặc <a href="mailto:dhphuc2212@gmail.com">dhphuc2212@gmail.com</a>.</p>

    <div class="foot-links">
      <a href="/">← Quay lại trang chủ dinhhuuphuc.com</a>
      <a href="/terms">Xem Điều khoản dịch vụ (Terms of Service) →</a>
    </div>
  </main>
</body>
</html>`;
    return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=UTF-8" } });
  }

  if (pathname === "/terms") {
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Điều khoản dịch vụ (Terms of Service) — Đinh Hữu Phúc</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b0f14; color: #f8fafc; line-height: 1.68; margin: 0; padding: 32px 16px; }
    .card { max-width: 820px; margin: 0 auto; background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: clamp(20px, 4vw, 36px); }
    h1 { font-size: 1.6rem; margin-top: 0; color: #10b981; }
    h2 { font-size: 1.12rem; margin-top: 26px; color: #f8fafc; }
    p, li { color: #cbd5e1; font-size: 0.96rem; }
    li { margin-bottom: 6px; }
    a { color: #34d399; text-decoration: none; font-weight: 500; }
    a:hover { text-decoration: underline; }
    .meta { font-size: 0.86rem; color: #94a3b8; margin-bottom: 20px; }
    .foot-links { margin-top: 28px; padding-top: 16px; border-top: 1px solid #1f2937; display: flex; gap: 16px; flex-wrap: wrap; font-size: 0.9rem; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Điều khoản dịch vụ (Terms of Service)</h1>
    <div class="meta">Cập nhật lần cuối: 28/12/2026 • Website: <strong>dinhhuuphuc.com</strong></div>

    <h2>1. Phạm vi dịch vụ</h2>
    <p>Website <strong>dinhhuuphuc.com</strong> cung cấp trang thông tin cá nhân, danh mục sản phẩm công việc (Gạo Ông Du), trò chơi giải trí (Mini Game) và bộ tiện ích cá nhân gồm: Trợ lý AI đặt lịch, đồng bộ Google Calendar/Tasks, Theo dõi Subscription &amp; hạn chứng từ, QuickDrop chuyển nhanh tệp/tin nhắn đa thiết bị, Second Brain và các công cụ văn phòng trực tuyến.</p>

    <h2>2. Trách nhiệm người dùng</h2>
    <ul>
      <li>Người dùng chịu trách nhiệm đối với nội dung sự kiện, ghi chú và tệp tin mình tạo, tải lên hoặc đồng bộ trong tài khoản của mình.</li>
      <li>Không sử dụng các công cụ AI, biểu mẫu hoặc tiện ích lưu trữ trên trang cho mục đích vi phạm pháp luật, phát tán mã độc hoặc gây quá tải hệ thống.</li>
    </ul>

    <h2>3. Giới hạn trách nhiệm</h2>
    <p>Các nội dung tóm tắt, nhận diện ngày hạn PO hoặc gợi ý đặt lịch từ Trợ lý AI mang tính chất hỗ trợ tăng tốc thao tác; người dùng vui lòng kiểm tra lại thông tin trước khi lưu chính thức vào Google Calendar hoặc sử dụng trong công việc.</p>

    <h2>4. Quyền riêng tư &amp; dữ liệu</h2>
    <p>Mọi vấn đề liên quan đến quyền truy cập và bảo vệ dữ liệu tài khoản Google được quy định chi tiết tại <a href="/privacy">Chính sách quyền riêng tư</a>.</p>

    <h2>5. Thông tin liên hệ</h2>
    <p>Liên hệ cá nhân: <a href="mailto:dhphuc2212@dinhhuuphuc.com">dhphuc2212@dinhhuuphuc.com</a> • Liên hệ công việc (Gạo Ông Du): <a href="mailto:info@gaoongdu.vn">info@gaoongdu.vn</a>.</p>

    <div class="foot-links">
      <a href="/">← Quay lại trang chủ dinhhuuphuc.com</a>
      <a href="/privacy">Xem Chính sách quyền riêng tư (Privacy Policy) →</a>
    </div>
  </main>
</body>
</html>`;
    return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=UTF-8" } });
  }

  return null;
}
