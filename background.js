// 필수는 아니지만 v3에서 background script는 반드시 등록 필요
chrome.runtime.onInstalled.addListener(() => {
    console.log("상품 조사 기록기 익스텐션 설치됨");
    // 초기 데이터 구조 생성
    chrome.storage.local.get(['entries'], (result) => {
        if (!result.entries) {
            chrome.storage.local.set({ entries: [] });
        }
    });
});

// 메시지 리스너 추가
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "getCurrentTab") {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            sendResponse({ tab: tabs[0] });
        });
        return true;
    }
});

// 단축키 이벤트 리스너
chrome.commands.onCommand.addListener((command) => {
    switch (command) {
        case 'open-popup':
            // 팝업 열기 - 새 탭에서 팝업 열기
            chrome.tabs.create({
                url: chrome.runtime.getURL('popup.html')
            });
            break;
            
        case 'quick-export':
            // 바로 내보내기
            quickExport();
            break;
            
        case 'quick-save':
            // 바로 저장
            quickSave();
            break;
            
        case 'open-view':
            // 목록 보기
            chrome.tabs.create({
                url: chrome.runtime.getURL('view.html')
            });
            break;
    }
});

// 바로 내보내기 함수
async function quickExport() {
    try {
        // 현재 탭 정보 가져오기
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];
        
        // 현재 페이지의 정보 수집
        const results = await chrome.scripting.executeScript({
            target: { tabId: currentTab.id },
            function: collectPageInfo
        });
        
        const pageInfo = results[0].result;
        
        // 스크린샷 촬영
        const screenshot = await chrome.tabs.captureVisibleTab(null, {
            format: 'png',
            quality: 90
        });
        
        // 데이터 내보내기
        const data = {
            url: currentTab.url,
            title: currentTab.title,
            timestamp: new Date().toISOString(),
            screenshot: screenshot,
            ...pageInfo
        };
        
        // 기존 양식에 맞게 파일명 생성
        const sanitizedUrl = currentTab.url
            .replace(/(^\w+:|\/\/)/, "")
            .replace(/[^a-zA-Z0-9]/g, "_")
            .substring(0, 50);
        const date = new Date().toISOString().split("T")[0];
        const imgFileName = `screenshot_${sanitizedUrl}_${date}.png`;
        const jsonFileName = `data_${sanitizedUrl}_${date}.json`;
        
        // JSON 파일을 data URL로 변환하여 다운로드
        const jsonData = JSON.stringify(data, null, 2);
        const jsonDataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonData);
        
        await chrome.downloads.download({
            url: jsonDataUrl,
            filename: jsonFileName
        });
        
        // 스크린샷 다운로드
        await chrome.downloads.download({
            url: screenshot,
            filename: imgFileName
        });
        
        // 알림 표시
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: '내보내기 완료',
            message: '상품 정보와 스크린샷이 성공적으로 내보내졌습니다.'
        });
        
    } catch (error) {
        console.error('내보내기 오류:', error);
        // 오류 시에도 알림 표시
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: '내보내기 오류',
            message: '내보내기 중 오류가 발생했습니다.'
        });
    }
}

// 바로 저장 함수
async function quickSave() {
    try {
        // 현재 탭 정보 가져오기
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];
        
        // 현재 페이지의 정보 수집
        const results = await chrome.scripting.executeScript({
            target: { tabId: currentTab.id },
            function: collectPageInfo
        });
        
        const pageInfo = results[0].result;
        
        // 새 엔트리 생성
        const newEntry = {
            id: Date.now().toString(),
            url: currentTab.url,
            title: currentTab.title,
            timestamp: new Date().toISOString(),
            ...pageInfo
        };
        
        // 기존 데이터에 추가
        const result = await chrome.storage.local.get(['entries']);
        const entries = result.entries || [];
        entries.push(newEntry);
        
        await chrome.storage.local.set({ entries: entries });
        
        // 알림 표시
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: '저장 완료',
            message: '상품 정보가 성공적으로 저장되었습니다.'
        });
        
    } catch (error) {
        console.error('저장 오류:', error);
    }
}

// 페이지 정보 수집 함수 (content script에서 실행)
function collectPageInfo() {
    const info = {
        price: '',
        description: '',
        images: []
    };
    
    // 가격 정보 수집 (다양한 셀렉터 시도)
    const priceSelectors = [
        '.price', '.cost', '.amount', '.value',
        '[class*="price"]', '[class*="cost"]', '[class*="amount"]',
        'span:contains("원")', 'span:contains("₩")', 'span:contains("$")'
    ];
    
    for (const selector of priceSelectors) {
        const element = document.querySelector(selector);
        if (element && element.textContent.trim()) {
            info.price = element.textContent.trim();
            break;
        }
    }
    
    // 상품 설명 수집
    const descSelectors = [
        '.description', '.detail', '.info', '.summary',
        '[class*="desc"]', '[class*="detail"]', '[class*="info"]'
    ];
    
    for (const selector of descSelectors) {
        const element = document.querySelector(selector);
        if (element && element.textContent.trim()) {
            info.description = element.textContent.trim().substring(0, 200);
            break;
        }
    }
    
    // 이미지 수집
    const images = document.querySelectorAll('img');
    images.forEach(img => {
        if (img.src && !img.src.includes('data:')) {
            info.images.push(img.src);
        }
    });
    
    return info;
}
  