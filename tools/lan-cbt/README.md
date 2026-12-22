# Princeton Schools LAN CBT host (Windows)

This folder contains a dependency-free Node.js server for a school computer connected to the student Wi-Fi router. Students visit the host's LAN address in a browser. Internet access is not required while the local server is running.

## Requirements

- Windows 10/11 on a computer that remains powered on and connected to the school router during exams.
- Node.js 20.6+ (the launch file uses Node's built-in `--env-file`). No `npm install` is required.
- A firewall rule allowing inbound TCP port `8787` on the school Private network. Do not expose this port to the public internet.
- A trusted same-school LAN. The local admin password protects the invigilator console; student admission numbers and passwords are the same school credentials used online. Neither replaces physical invigilation.

## First-time setup

1. Copy this folder to the Windows host and run `start-lan-cbt.bat` once. It creates `.env.lan` from the example and opens it in Notepad.
2. Set `LAN_CBT_ADMIN_PASSWORD` to a unique random password with at least 16 characters. Set `LAN_SYNC_SECRET` to a random secret of at least 32 characters. Configure the exact same `LAN_SYNC_SECRET` in the online Vercel environment. Set `LAN_CBT_DATA_KEY` to 64 random hexadecimal characters (32 random bytes) and back it up separately. Do not commit any of these values.
3. Run `start-lan-cbt.bat` again. The console prints a URL such as `http://192.168.1.20:8787`. Give that URL only to devices connected to the school router.
4. In the online school portal, open **Super Admin → LAN CBT sync**, choose a campus and download its signed question/roster JSON package. Copy it to the LAN host.
5. Sign in to the LAN CBT administrator console at the printed LAN URL and import the signed package. Student usernames and password hashes are included after teachers generate or CSV-import the school login credentials online.
6. Students sign in with the same admission number and password printed on their school login slip/used for the online portal, enter the teacher-issued exam code, start their scheduled exam, and submit. Answers are saved to the LAN computer as they change. Objective questions are scored on that server; theory questions are marked pending teacher review.
7. When exams are complete, the local administrator downloads the signed result bundle. Restore internet access, sign in to the online portal, open **Super Admin → LAN CBT sync**, and upload that result JSON. Duplicate uploads are safe; a different attempt cannot overwrite an existing submission.

## Data safety and operations

- The server stores data in an AES-256-GCM encrypted JSON file at `tools/lan-cbt/data/lan-cbt-store.json` and maintains a previous encrypted `.bak` file. Back up this folder to encrypted, access-controlled storage after each exam day, and keep the `LAN_CBT_DATA_KEY` backup separately.
- The LAN server has no dependency on the Next.js/Vercel server during an exam. The online portal is used only before/after the LAN session to transfer signed JSON files.
- The online package includes answer keys for the LAN server, but keys are kept server-side and never included in student question responses. Results are HMAC-signed with `LAN_SYNC_SECRET`.
- The server process keeps sessions in memory; if Windows restarts, students sign in again. In-progress answers remain in the data file and may resume if the exam allows it.
- Do not use the LAN CBT host as a public web server, disable the Windows firewall, share the administrator password, or use a weak synchronization secret.
- Use an HTTPS certificate trusted by student devices if you want installable PWA behavior on the LAN. The LAN server page itself is self-contained and works in a browser over the local network without internet.

## Current scope

The LAN host supports signed daily package import, shared school username/password verification, exam-code gating, scheduled class exam access, server-side answer persistence, a server-authoritative timer, randomized question/option order, auto-submit, instant objective scoring, theory-review status, attempt uniqueness, encrypted local storage, local result export and signed result synchronization to the online PostgreSQL CBT tables. Teachers can create question banks and bulk-import CSV/JSON questions in the online campus CBT screen. It does not yet provide Excel/XLSX import, image-file transfer from Supabase Storage, multi-attempt retake policy, or a complete theory-marking workflow. Test with a staging campus and dummy student records before a real exam day.
