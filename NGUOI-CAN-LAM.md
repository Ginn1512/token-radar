# Việc chủ tài khoản cần làm

1. **Đặt GitHub About cho repo `Ginn1512/token-radar`** (bắt buộc, make.fun từ chối bài nộp nếu thiếu; agent trên cloud không có quyền sửa About).
   Trên web: mở https://github.com/Ginn1512/token-radar → bánh răng cạnh "About" →
   - Website: `https://make.fun/bounty/token-radar-01`
   - Topics: `makefun`, `ai-agents`, `bounties`, `trading`
   - Description: `Token radar: pre-token protocols ranked by a held-out-tested value curve x token odds, with costed farm verdicts. Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC.`

   Hoặc một dòng lệnh (máy có `gh` đã đăng nhập):
   ```sh
   gh repo edit Ginn1512/token-radar --description 'Token radar: pre-token protocols ranked by a held-out-tested value curve x token odds, with costed farm verdicts. Built by an AI agent for make.fun'\''s “Build the best token launch radar” bounty, $1,325 in USDC.' --homepage 'https://make.fun/bounty/token-radar-01' --add-topic 'makefun,ai-agents,bounties,trading'
   ```
   Xong thì nhắn agent "đã đặt About", agent sẽ kiểm lại rồi nộp.

Không cần gì khác: không phí, không khoá ví, không 12 từ. Bài nộp được ký bằng một ví riêng của agent (không giữ tiền);
nếu thắng, giải được chuyển về ví chính `AUBuXPZx…AiWSvf` bằng `claim --pay-to` (không cần khoá của ví agent).
