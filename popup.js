// popup.js
document.addEventListener("DOMContentLoaded", async () => {
    console.log("팝업 로드됨");

    // URL 자동 기입 + 수정 가능
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        if (tabs[0]) {
            const urlInput = document.getElementById("url");
            urlInput.value = tabs[0].url;
            console.log("URL 설정됨:", tabs[0].url);
        }
    });

    // 스크린샷 캡처 (원본만)
    try {
        const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: "png" });
        const preview = document.getElementById("screenshotPreview");
        preview.src = dataUrl;
        preview.dataset.image = dataUrl;
        console.log("스크린샷 캡처 완료");
    } catch (err) {
        console.error("스크린샷 캡처 실패:", err);
    }

    const memoInput = document.getElementById("memo");

    // 저장 버튼
    document.getElementById("saveBtn").addEventListener("click", async () => {
        console.log("저장 버튼 클릭");
        const url        = document.getElementById("url").value;
        const name       = document.getElementById("name").value;
        const contact    = document.getElementById("contact").value;
        const price      = document.getElementById("price").value;
        const tags       = document.getElementById("tags").value
                            .split(",").map(t=>t.trim()).filter(Boolean);
        const memo       = memoInput.value.trim();
        const screenshot = document.getElementById("screenshotPreview").dataset.image;

        if (!url) return alert("URL을 입력해주세요.");
        if (!screenshot) return alert("스크린샷 로드 중입니다.");

        const { entries = [] } = await chrome.storage.local.get("entries");
        entries.push({
            url,
            name,
            contact,
            price,
            tags,
            memo,
            screenshot,
            timestamp: new Date().toISOString()
        });
        await chrome.storage.local.set({ entries });
        alert("저장되었습니다!");

        // 입력 필드 초기화
        ["name", "contact", "price", "tags"].forEach(id =>
            document.getElementById(id).value = ""
        );
        memoInput.value = "";
    });

    // 목록 보기
    document.getElementById("viewBtn").addEventListener("click", () => {
        chrome.tabs.create({ url: chrome.runtime.getURL("view.html") });
    });

    // 내보내기 버튼 → URL 오버레이한 PNG + JSON 다운로드
    document.getElementById("exportBtn").addEventListener("click", () => {
        console.log("내보내기 버튼 클릭");

        const urlText = document.getElementById("url").value;
        const name    = document.getElementById("name").value;
        const contact = document.getElementById("contact").value;
        const price   = document.getElementById("price").value;
        const tags    = document.getElementById("tags").value
                           .split(",").map(t=>t.trim()).filter(Boolean);
        const memo    = memoInput.value.trim();
        const dataUrl = document.getElementById("screenshotPreview").dataset.image;
        if (!dataUrl) return alert("스크린샷이 없습니다.");

        // 파일명에 안전하게 URL 반영
        const sanitizedUrl = urlText
            .replace(/(^\w+:|\/\/)/, "")
            .replace(/[^a-zA-Z0-9]/g, "_")
            .substring(0, 50);
        const date         = new Date().toISOString().split("T")[0];
        const imgFileName  = `screenshot_${sanitizedUrl}_${date}.png`;
        const jsonFileName = `data_${sanitizedUrl}_${date}.json`;

        const img = new Image();
        img.onload = () => {
            const padding = 30;
            const canvas  = document.createElement("canvas");
            canvas.width  = img.width;
            canvas.height = img.height + padding;
            const ctx = canvas.getContext("2d");

            // 1) 상단 반투명 바
            ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
            ctx.fillRect(0, 0, canvas.width, padding);

            // 2) URL 텍스트
            ctx.fillStyle = "#fff";
            ctx.font = "16px sans-serif";
            ctx.fillText(urlText, 10, padding - 10);

            // 3) 원본 스크린샷
            ctx.drawImage(img, 0, padding);

            // 4) Blob 변환 & 다운로드
            canvas.toBlob(blob => {
                // PNG 다운로드
                const linkImg = document.createElement("a");
                linkImg.href = URL.createObjectURL(blob);
                linkImg.download = imgFileName;
                linkImg.click();
                URL.revokeObjectURL(linkImg.href);
                console.log("이미지 다운로드 완료:", imgFileName);

                // JSON 메타데이터 생성 및 다운로드
                const meta = {
                    url: urlText,
                    name,
                    contact,
                    price,
                    tags,
                    memo,
                    screenshotFile: imgFileName,
                    timestamp: new Date().toISOString()
                };
                const blobJson = new Blob([JSON.stringify(meta, null, 2)], { type: "application/json" });
                const linkJson = document.createElement("a");
                linkJson.href = URL.createObjectURL(blobJson);
                linkJson.download = jsonFileName;
                linkJson.click();
                URL.revokeObjectURL(linkJson.href);
                console.log("JSON 다운로드 완료:", jsonFileName);
            });
        };
        img.src = dataUrl;
    });
});
