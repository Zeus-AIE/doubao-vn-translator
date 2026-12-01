# Doubao tiếng Việt

Tiện ích Chrome dành cho [Doubao web](https://www.doubao.com/). Tiện ích dịch giao diện và phản hồi từ tiếng Trung sang tiếng Việt, đồng thời có thể dịch tin nhắn bạn nhập sang tiếng Trung trước khi gửi.

- **Giao diện tiếng Việt** cho các menu, nút, gợi ý và thông báo mà tiện ích nhận diện được.
- **Tin nhắn gửi đi** được dịch sang tiếng Trung. Với tin nhắn mới được nhận diện trong phiên hiện tại, bong bóng hiển thị lại câu tiếng Việt bạn đã gõ.
- **Hiển thị hội thoại** theo chế độ **Chỉ tiếng Việt** hoặc **Song ngữ**. Nút **Hiện bản gốc** cho phép đối chiếu nội dung tiếng Trung của từng tin.

## Cài đặt trên Chrome

1. Tải mã nguồn bằng **Code → Download ZIP** trên GitHub rồi giải nén. Bạn cũng có thể dùng Git nếu có quyền truy cập kho.

   ```bash
   git clone https://github.com/Zeus-AIE/doubao-vn-translator.git
   ```

2. Mở `chrome://extensions/` và bật **Chế độ dành cho nhà phát triển**.
3. Chọn **Tải tiện ích đã giải nén** rồi chọn thư mục chứa `manifest.json`. Tiện ích chạy trực tiếp từ mã nguồn, không cần cài Node.js hay chạy lệnh build.
4. Mở [Doubao](https://www.doubao.com/) và đăng nhập nếu được yêu cầu. Nếu tab Doubao đã mở khi cài tiện ích, hãy tải lại trang.
5. Bấm biểu tượng **Doubao Vietnamese Auto-Translator** trên thanh công cụ Chrome. Nếu chưa thấy biểu tượng, mở menu **Tiện ích** (hình mảnh ghép) và ghim tiện ích.

## Sử dụng

| Tùy chọn trong popup | Tác dụng |
| --- | --- |
| **Bật tiện ích** | Bật hoặc tắt toàn bộ tính năng dịch. |
| **Tin nhắn gửi đi** | Dịch câu bạn nhập từ tiếng Việt sang tiếng Trung trước khi gửi cho Doubao. |
| **Hiển thị bản dịch hội thoại** | Hiển thị tiếng Việt cho tin đã gửi và phản hồi của Doubao. |
| **Giao diện Doubao** | Dịch các thành phần giao diện mà tiện ích nhận diện được. |
| **Hiển thị hội thoại** | **Chỉ tiếng Việt** ẩn bản gốc khi có bản dịch. **Song ngữ** hiển thị cả hai. |

Mặc định, tiện ích thử **Chrome Translator trên thiết bị** khi gói ngôn ngữ đã sẵn sàng và chuyển sang **Google Translate** khi cần. Nếu popup hiện **Downloadable**, bạn có thể bấm **Tải gói ngôn ngữ ngoại tuyến**. Chrome có thể yêu cầu bấm thêm lần nữa cho chiều dịch còn lại.

## Dùng Gemini cho chiều gửi (tùy chọn)

Tạo khóa API trong [Google AI Studio](https://aistudio.google.com/apikey), rồi nhập các thông tin sau trong popup.

| Mục | Giá trị |
| --- | --- |
| **Bộ dịch tin nhắn gửi đi** | **LLM tùy chỉnh · Việt → Trung** |
| **URL API** | `https://generativelanguage.googleapis.com/v1beta` |
| **Tên mô hình** | Ví dụ `gemini-3.5-flash-lite`, nếu dự án của bạn có quyền dùng mô hình này. |
| **Khóa API** | Khóa của bạn, nhập trực tiếp trong popup. |

Giữ **Dịch vụ** ở **Chrome trên thiết bị / Google miễn phí** để chỉ dùng Gemini cho tin nhắn gửi đi. Khi bật tùy chọn này, câu tiếng Việt cần dịch được gửi đến Gemini, sau đó bản tiếng Trung được gửi đến Doubao. Hạn mức và chi phí phụ thuộc vào gói API của dự án. [Hạn mức Google AI Studio](https://aistudio.google.com/rate-limit) · [Bảng giá Gemini](https://aistudio.google.com/docs/pricing)

Khóa API và cài đặt popup được lưu trong bộ nhớ cục bộ của tiện ích trên Chrome. Giữ khóa ngoài mã nguồn, ảnh chụp và các tệp đưa lên GitHub.

## Cập nhật và xử lý lỗi

- **Sau khi cập nhật mã nguồn**, vào `chrome://extensions/`, bấm **Tải lại ↻** trên thẻ tiện ích rồi tải lại tab Doubao.
- **Khi Doubao hiểu sai câu gửi**, bấm **Hiện bản gốc** dưới tin nhắn để kiểm tra bản tiếng Trung thực sự đã gửi. Bạn có thể đổi **Bộ dịch tin nhắn gửi đi** mà vẫn giữ dịch vụ chung cho giao diện và phản hồi.
- **Khi nhãn tiếng Việt chưa đúng**, thử **Xóa bộ nhớ đệm** trong popup rồi tải lại trang. Một số nhãn có thể cần cập nhật sau khi Doubao thay đổi giao diện.
- **Khi cần báo nhãn còn sót**, bật **Thu thập chuỗi giao diện**, mở mục cần kiểm tra rồi bấm **Xuất JSON**. Xem lại nội dung tệp trước khi chia sẻ vì nó có thể chứa chuỗi xuất hiện trong phiên của bạn.
