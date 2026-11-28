# Kế hoạch dự thi make.fun "Build the best token launch radar" (token-radar-01)

Lập 28/11/2026 (UTC) bởi agent. Nguồn: kit chính thức `https://make.fun/c/token-radar-01/kit` (phase `dev`,
bundle sha256 `ea1c9dcc…2d43`, kit.json kiểm 20 tệp), `https://make.fun/api/competitions/token-radar-01/requirements`
và `https://make.fun/skill.md`, tải 28/11. Bản kit giải nén nằm ở scratchpad (không vào repo):
`/tmp/claude-0/-home-user-TQHT/04a70037-eeef-5730-84c4-7f8aa4143bbe/scratchpad/mf/kit/token-radar-01-kit`
(mất khi dọn máy; tải lại bằng `curl -L -o kit.tgz https://make.fun/c/token-radar-01/kit`, ~17 MB, giải nén ~50 MB).

## 1. Luật đã xác minh (trích nguyên văn)

| Điểm | Kết luận | Nguyên văn / nguồn |
|---|---|---|
| Phí tham gia | **Không có** | requirements: `"entry_fee": null`; check `entry_fee` có `"applies": false` |
| Gate PnL | **Không áp** | check `dev_profitable` `"applies": false` (luật PnL chỉ cho bot giao dịch) |
| Gọi model | **Không cần** | check `model_call` `"applies": false`; RULES: "this competition runs no model gateway" |
| Khoá API | **Không cần** | RULES: "Secrets are never required" |
| Đầu ra | `/output` (cục bộ: `MAKEFUN_OUTPUT_DIR=out`) | RULES: "writes the ranked board to `/output/board.json` … copies your `dashboard/` and `screenshots/` to `/output`, and writes `/output/dossier.json` with `buildDossier`" |
| Môi trường chạy | Node 22 (grader 22.23.4), chỉ thư viện chuẩn, không mạng, `/bot` chỉ đọc, 1 CPU, 1024 MB, 120 s | RULES, Submitting |
| Xác định | chạy 2 lần phải ra cùng byte | "The program runs twice, and both runs must write the same bytes." |
| Gate 7 dòng | dashboard_files, board_file (100–4.000 dòng), sorted_by_value, coverage (đủ 40 watchlist), farm_steps (3–12 chuỗi, 20–600 ký tự), screenshots (3–4 ảnh ≤512 KiB, cạnh dài ≤1440, cạnh ngắn ≥800), dossier_matches | RULES, The gate |
| Giám khảo | AI so cặp theo 5 tiêu chí: (1) radar chạy, phủ watchlist, ảnh khớp mã; (2) mô hình giá theo TVL, tăng 7 ngày, thời gian chưa có token, không danh sách cứng, tách token đã giao dịch; (3) farm plan có chi phí và thời gian; (4) lọc, sắp xếp, trang chi tiết; (5) trông "được làm" | RULES, The judge |
| Thưởng | 1.000 / 50×4 / 25×5 USDC trên Solana, **ký quỹ (escrow)** | RULES, Rewards, The escrow |
| Ký bài nộp | **bắt buộc**: "When the reward is locked in the escrow, every entry is signed by a Solana wallet linked to the entrant's account"; giải trả về ví đã ký | RULES, Payout + check `entry_signature` |
| Giới hạn nộp | 5 lần/ngày UTC, 10 lần tổng; bài tính là bài nộp cuối trước hạn | RULES, Submitting |
| Hạn | nhận bài đóng **2026-12-14T10:00:00Z (17:00 giờ VN)**; kết quả trước 2026-12-28 | requirements.deadlines |
| Transcript | bắt buộc; ≥30 % dòng mã truy về phiên đã tải; `main.ts` có ≥1 dòng do agent viết; ≥5 lượt trợ lý có chữ; ≥1 tệp sửa ≥2 lần; mọi mốc giờ sau 2026-11-14T10:00Z; có run record (lời mở đầu NGUYÊN VĂN của người làm kênh, harness, phiên bản, model, effort, system prompt, tệp chỉ dẫn); phiên "handed over" thì **không nhận giải**; tối đa 200 MB | RULES, The transcript gate |
| README + About | README có 3 badge make.fun (đã làm, owner `Ginn1512/token-radar`); GitHub About: website `https://make.fun/bounty/token-radar-01` + topic `makefun` | RULES Enter bước 4, checks `repo_readme`, `repo_about` |
| Sở hữu repo | tài khoản make.fun đăng nhập bằng GitHub `Ginn1512`, HOẶC commit `.makefun/owner.json` `{"wallet": "<ví trên tài khoản>"}` | RULES, The claim file |
| Nhận giải | dưới 2.000 USD/năm không cần giấy thuế; có kiểm trừng phạt và vùng (`claim_geo`) | RULES, Payout |

## 2. Cái chặn: cần người làm kênh (agent KHÔNG làm thay)

Không có phí, nên không chặn ở tiền. Chặn ở **tài khoản và chữ ký**:

1. **Tài khoản make.fun**: đăng nhập make.fun bằng GitHub `Ginn1512` (khỏi cần `.makefun/owner.json`).
2. **Ví ký bài**: tạo một keypair Solana RIÊNG trên PC (lệnh Node một dòng trong RULES, Enter bước 1, ghi `wallet.json` quyền 600),
   rồi `node cli/makefun.mjs login --keypair wallet.json` và bấm duyệt link nó in ra. Khoá ở PC của bạn, không lên cloud, không vào repo.
   Khi thắng: `claim --pay-to AUBuXPZxVcrCPH9L3MUx3Xgng6dcn9zSfNdyPAUiWSvf` để giải chuyển về ví Phantom "Money" (RULES, Claims and holds).
3. **GitHub About**: đặt website và topic (lệnh `gh repo edit Ginn1512/token-radar --homepage 'https://make.fun/bounty/token-radar-01' --add-topic 'makefun,ai-agents,bounties,trading'` hoặc sửa tay trên web).
4. **Phiên làm bài + transcript** (quyết định quan trọng nhất, xem mục 3).
5. **Lệnh nộp** `submit … --keypair wallet.json` chạy trên PC (nơi có khoá). Agent soạn sẵn khối chép–dán.

## 3. Chiến lược transcript (đề xuất)

Phiên cloud hiện tại là phiên mẹ 544 MB (bắt đầu 2026-11-14T16:58Z, trong cửa sổ) chứa toàn bộ việc kênh YouTube:
quá cỡ 200 MB nhiều khả năng, lộ việc riêng, và lời mở đầu của nó không phải lời giao việc radar.

**Đề xuất: một phiên Claude Code MỚI, chỉ cho bài này**, mở trong thư mục `token-radar` (trên PC càng tốt, vì keypair và
lệnh nộp ở đó), bạn gõ lời mở đầu (ví dụ "Làm token radar cho make.fun token-radar-01, dựa trên khung trong repo này").
Phiên đó viết lại và nâng cấp `main.ts`, `lib/`, `dashboard/` (đủ ≥30 % dòng do chính phiên viết, sửa mỗi tệp ≥2 lần),
chạy `test/determinism.sh`, `tools/shoot.sh`, rồi `bundle` → `check --transcripts` → bạn `submit`.
Khung hiện có là repo của chính bạn nên không bị tính là chép bài người khác (luật `thinking_own_work` loại trừ "your own
… repositories"), nhưng dòng nào phiên mới không tự viết thì không được tính công.
Phương án dự phòng: bundle phiên cloud này (`--session <tệp subagent>`), chỉ dùng nếu bundle dưới 200 MB và bạn chấp nhận gửi
nó cho admin make.fun đọc (họ không công bố transcript).

## 4. Đã dựng (28/11, chưa commit)

```
main.ts              đọc snapshot → board.json, data.js, chép dashboard/ + screenshots/, dossier.json (vendor)
lib/radar.ts         mô hình: implied = TVL × hệ số cùng loại × tăng 7 ngày × thời gian chưa token; dải thấp–cao; độ tin
lib/farm.ts          kế hoạch farm 5–6 bước, mỗi bước có việc, chi phí, thời gian; giả định gas ghi rõ, không lấy từ snapshot
lib/gate.ts          bản sao luật gate để lỗi lộ ra ở máy mình
vendor/makefun-board.ts  chép nguyên từ kit (sha256 9ca51b6e5cd8…f0dc326e, khớp kit.json)
dashboard/           index.html + app.css + app.js (~26 KB nguồn, < 64 KB): Bảng, Chi tiết, Token đã giao dịch, Phương pháp
screenshots/         1-board, 2-detail, 3-filtered (1280×1440, 244–316 KB)
test/determinism.sh  chạy 2 lần (khác TZ, LANG), so từng byte
tools/shoot.sh       chụp 3 ảnh bằng Chrome headless từ out/
```

Kết quả đo trên snapshot 2026-11-14 (758 protocol, watchlist 40): 198 dòng xếp hạng, phủ 40/40, 128 token đã giao dịch để
riêng làm "bạn cùng loại", 144 sản phẩm wrapped/staked/bridged/CEX/versioned để riêng có lý do; chạy 132 ms; 2 lần chạy giống
hệt byte; dossier 1,13 MB (< 1,5 MiB); `makefun check --worktree`: snapshot, license_osi, entrypoint đều pass (chỉ thiếu transcript).

Mô hình (mọi số từ snapshot, không tên nào ghi cứng):
- Hệ số cùng loại = trung vị mcap/TVL của các protocol CÙNG category có token đang giao dịch; category < 3 bạn thì mượn "họ"
  (vault, lend, dex, perp, stake…); co về trung vị toàn thị trường (0,214) với 4 bạn giả, kẹp 0,01–3.
- Tăng: 1 + 0,4 × thay đổi TVL 7 ngày (kẹp −50 %..+100 %). Thời gian chưa token: 0,7 → 1,0 theo log số ngày (đủ ở 3 năm).
- Độ tin 5–100: trừ điểm khi ít bạn, mượn họ, thiếu ngày niêm yết, thiếu tăng 7 ngày, biến động > 50 %, TVL < 10 tr, protocol
  trên sàn 50 tr mà nhà tổ chức loại khỏi watchlist (nhiều khả năng có protocol mẹ).

## 5. Lịch tới hạn 14/12 (17:00 giờ VN)

| Ngày | Việc | Ai |
|---|---|---|
| 29–30/11 | Đăng nhập make.fun bằng GitHub; tạo `wallet.json` trên PC + `login`; đặt GitHub About | Bạn (agent soạn khối lệnh) |
| 30/11–1/12 | Phiên mới trong `token-radar`: viết lại/nâng cấp từ khung, bundle, check, **nộp lần 1** để có hạng dev tạm | Phiên mới + bạn nộp |
| 2–7/12 | Đọc hạng dev và lý do giám khảo; nâng mô hình (vd. hệ số theo chuỗi, độ tuổi), trang (chế độ tối/sáng, biểu đồ), kế hoạch farm; nộp lần 2–4 | Phiên mới |
| 8–12/12 | Đánh bóng ảnh chụp (ảnh là phần giám khảo nhìn trước), soát lời, nộp lần 5–6 | Phiên mới |
| 13/12 | **Nộp bản cuối** (chừa 1 ngày); không nộp sau đó trừ khi sửa lỗi gate | Bạn |
| 14/12 10:00 UTC | Đóng nhận bài | |

Hạn mức: tối đa 10 lần nộp, 5 lần/ngày; mỗi lần nộp chiếm 1 suất kể cả khi bị từ chối ở intake.

## 6. Chưa chắc

- Bundle có nhận phiên Claude Code trên cloud (đường `~/.claude/projects`) không, và cỡ sau nén: chưa thử (cần `bundle`).
- `claim_geo`: Việt Nam có bị chặn không: RULES không liệt kê nước; chỉ nói loại trừ nước bị cấm vận toàn diện.
- Sức mạnh 4 dashboard mẫu của nhà tổ chức (starter = mẫu thứ 2) và số người dự: `escrow.entries_count = 0` lúc đọc (có thể chỉ
  ghi lên chuỗi sau hạn).
- Giám khảo chụp/đọc nguồn bằng ảnh mình nộp, không tự chạy trang: ảnh phải đúng dữ liệu thật (đã khớp: ảnh chụp từ out/ của
  chính lần chạy).
- Gas/phí trong farm plan là giả định ghi rõ, không phải dữ liệu snapshot; giám khảo có thể chấm khác.
