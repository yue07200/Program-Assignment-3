/**
 * ==========================================================================
 * uiController.js - 網頁 DOM 渲染、自訂志願排序與 LocalStorage 緩存控制器
 * ==========================================================================
 */

document.addEventListener("DOMContentLoaded", () => {
    // DOM 核心元素快取
    const projectDomainSelect = document.getElementById('projectDomain');
    const preferenceSection = document.getElementById('preferenceSection');
    const professorSortList = document.getElementById('professorSortList');
    const studentForm = document.getElementById('studentForm');

    // ==========================================
    // 1. LocalStorage 自動緩存讀取與儲存管理
    // ==========================================
    function loadSavedData() {
        const savedStudents = localStorage.getItem('matching_system_students');
        if (savedStudents) {
            students = JSON.parse(savedStudents);
        } else {
            students = [];
        }

        const savedResults = localStorage.getItem('matching_system_results');
        updateStatusUI();
        if (savedResults) {
            renderMatchingResults(JSON.parse(savedResults));
        }
    }

    function saveToLocalStorage(results = null) {
        localStorage.setItem('matching_system_students', JSON.stringify(students));
        if (results) {
            localStorage.setItem('matching_system_results', JSON.stringify(results));
        } else {
            localStorage.removeItem('matching_system_results');
        }
    }

    // ==========================================
    // 2. 利用事件代理處理箭頭 ▲ ▼ 上下移動與志願序標籤刷新
    // ==========================================
    professorSortList.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;

        const direction = parseInt(btn.getAttribute('data-dir'));
        const currentItem = btn.closest('.sort-item');
        if (!currentItem) return;

        if (direction === -1 && currentItem.previousElementSibling) {
            professorSortList.insertBefore(currentItem, currentItem.previousElementSibling);
        } else if (direction === 1 && currentItem.nextElementSibling) {
            professorSortList.insertBefore(currentItem.nextElementSibling, currentItem);
        }

        const tags = professorSortList.querySelectorAll('.index-tag');
        tags.forEach((tag, idx) => {
            tag.textContent = `第 ${idx + 1} 志願`;
        });
    });

    // 監聽：當選取專題領域變更時，動態撈出符合學科需求的教授供學生「手動排序」
    projectDomainSelect.addEventListener('change', function() {
        const domain = this.value;
        professorSortList.innerHTML = ''; 
        
        if (domain && domainRequirements[domain]) {
            preferenceSection.classList.remove('hidden');
            const requiredMajors = domainRequirements[domain];

            let validProfs = Object.keys(professorsData).filter(profName => 
                requiredMajors.includes(professorsData[profName].major)
            );

            validProfs.forEach((profName, index) => {
                const prof = professorsData[profName];
                const isPerfectMatch = (domain === prof.expertise); 

                const div = document.createElement('div');
                div.className = "sort-item flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs shadow-2xs";
                div.innerHTML = `
                    <span class="bg-blue-600 text-white font-bold px-2 py-1 rounded text-center min-w-[56px] index-tag">第 ${index + 1} 志願</span>
                    <div class="flex-1 flex flex-col">
                        <span class="font-bold text-slate-800 text-sm">${profName}</span>
                        <div class="flex gap-1 mt-0.5">
                            <span class="text-[10px] text-slate-400">主修: ${prof.major}</span>
                            <span class="text-[10px] ${isPerfectMatch ? 'text-emerald-600 font-semibold' : 'text-slate-400'}">專長: ${prof.expertise} ${isPerfectMatch ? '🔥專長對位' : ''}</span>
                        </div>
                    </div>
                    <div class="flex gap-1">
                        <button type="button" data-dir="-1" class="px-2 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-100 font-bold text-slate-600 transition shadow-2xs">▲</button>
                        <button type="button" data-dir="1" class="px-2 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-100 font-bold text-slate-600 transition shadow-2xs">▼</button>
                    </div>
                    <input type="hidden" name="profPriority" value="${profName}">
                `;
                professorSortList.appendChild(div);
            });
        } else {
            preferenceSection.classList.add('hidden');
        }
    });

    // ==========================================
    // 3. 學生表單提交邏輯
    // ==========================================
    studentForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const name = document.getElementById('studentName').value.trim();
        const domain = projectDomainSelect.value;
        
        const hiddenInputs = professorSortList.querySelectorAll('input[name="profPriority"]');
        let preferences = [];
        hiddenInputs.forEach(input => preferences.push(input.value));

        if (!name || !domain || preferences.length === 0) return;

        students.push({
            id: "STU_" + Date.now(), 
            name: name,
            domain: domain,
            preferences: preferences, 
            matchResult: null // 新增時一律為未配對狀態
        });

        document.getElementById('studentName').value = '';
        projectDomainSelect.value = '';
        preferenceSection.classList.add('hidden');
        professorSortList.innerHTML = '';

        // 讀取目前的結果快取，維持原樣儲存，不主動重繪下方畫面
        const savedResults = localStorage.getItem('matching_system_results');
        const currentResults = savedResults ? JSON.parse(savedResults) : null;
        
        saveToLocalStorage(currentResults);
        updateStatusUI();
    });

    // ==========================================
    // 💡 刪除功能演算法優化：回歸公平機制，所有人隨時可刪除，且不干涉結果區塊
    // ==========================================
    window.deleteStudent = function(studentId) {
        // 從全域學生名單中移除
        students = students.filter(s => s.id !== studentId.toString());
        
        // 從現有的配對結果桶子中，也把這個人的名字抽掉
        const savedResults = localStorage.getItem('matching_system_results');
        let currentResults = savedResults ? JSON.parse(savedResults) : null;

        if (currentResults) {
            Object.keys(currentResults).forEach(profName => {
                currentResults[profName] = currentResults[profName].filter(s => s.id !== studentId.toString());
            });
        }

        // 同步寫回快取
        saveToLocalStorage(currentResults);
        updateStatusUI();
        
        // 🌟 關鍵修正：只有在底下的結果看板目前本來就是「打開顯示」的狀態下，刪除時才去即時局部更新它
        const matchingResultBlock = document.getElementById('matchingResultBlock');
        const isResultVisible = !matchingResultBlock.classList.contains('hidden');

        if (currentResults && isResultVisible) {
            renderMatchingResults(currentResults);
        }
    };

    // ==========================================
    // 4. 畫面狀態看板即時繪製
    // ==========================================
    window.updateStatusUI = function() {
        const currentStudentList = document.getElementById('currentStudentList');
        const studentCount = document.getElementById('studentCount');
        studentCount.textContent = `${students.length} 人`;

        if (students.length === 0) {
            currentStudentList.innerHTML = `暫無登記學生。`;
            currentStudentList.className = "space-y-2 max-h-60 overflow-y-auto custom-scrollbar text-xs text-slate-400 italic flex-1 flex items-center justify-center border border-dashed border-slate-200 rounded-xl bg-slate-50";
        } else {
            currentStudentList.className = "space-y-2 max-h-60 overflow-y-auto custom-scrollbar text-xs flex-1";
            currentStudentList.innerHTML = students.map(s => {
                let statusBadge = `<span class="bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-sm font-medium">⏳ 等待配對</span>`;
                
                if (s.matchResult) {
                    if (s.matchResult === "流標") {
                        statusBadge = `<span class="bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 rounded-sm font-medium">❌ 配對失敗</span>`;
                    } else {
                        statusBadge = `<span class="bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-sm font-bold">✅ 已配對：${s.matchResult}</span>`;
                    }
                }

                // 🌟 移除矛盾的鎖定狀態，所有人隨時都可以自由點擊「❌ 刪除」進行微調
                return `
                    <div class="bg-white border border-slate-100 p-2.5 rounded-xl flex justify-between items-center shadow-2xs">
                        <div>
                            <div class="flex items-center gap-2 mb-1">
                                <span class="font-bold text-slate-900 text-sm">${s.name}</span> 
                                <span class="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded-sm text-[10px] font-semibold">${s.domain}</span>
                            </div>
                            <div>${statusBadge}</div>
                        </div>
                        <div class="text-right">
                            <button type="button" onclick="deleteStudent('${s.id}')" class="text-[10px] text-rose-500 hover:text-rose-700 font-medium px-2 py-0.5 bg-rose-50 rounded-md border border-rose-100 transition shadow-2xs">❌ 刪除</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        const professorStatusList = document.getElementById('professorStatusList');
        professorStatusList.innerHTML = Object.keys(professorsData).map(name => {
            const prof = professorsData[name];
            return `
                <div class="bg-white border border-slate-100 p-2.5 rounded-xl flex justify-between items-center shadow-2xs">
                    <div>
                        <span class="font-bold text-slate-800 text-sm">${name}</span>
                    </div>
                    <div class="text-right">
                        <span class="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-medium">主修: ${prof.major}</span>
                        <span class="bg-amber-50 text-amber-700 border border-amber-100 px-1.5 py-0.5 rounded text-[10px] font-medium">專長: ${prof.expertise}</span>
                    </div>
                </div>
            `;
        }).join('');
    };

    // C. 繪製最終媒合收斂結果卡片
    function renderMatchingResults(profMatches) {
        const matchingResultBlock = document.getElementById('matchingResultBlock');
        const emptyResultBlock = document.getElementById('emptyResultBlock');
        const resultGrid = document.getElementById('resultGrid');

        resultGrid.innerHTML = '';
        emptyResultBlock.classList.add('hidden');
        matchingResultBlock.classList.remove('hidden');

        Object.keys(profMatches).forEach(profName => {
            const matchedStudents = profMatches[profName];
            const profInfo = professorsData[profName];
            
            const card = document.createElement('div');
            card.className = "border border-slate-200 rounded-2xl p-4 bg-white shadow-xs flex flex-col justify-between";
            
            let studentsHTML = '';
            if (matchedStudents.length === 0) {
                studentsHTML = `<p class="text-slate-400 italic text-xs py-3 text-center border border-dashed border-slate-100 rounded-xl bg-slate-50">⚠️ 本階段無專題學生配對成功</p>`;
            } else {
                studentsHTML = matchedStudents.map((s, idx) => {
                    const prefIndex = s.preferences.indexOf(profName);
                    
                    return `
                        <div class="flex justify-between items-center bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-xs">
                            <div class="flex items-center gap-2">
                                <span class="w-5 h-5 bg-emerald-600 text-white rounded-full flex items-center justify-center font-bold text-[10px]">${idx + 1}</span>
                                <span class="font-bold text-slate-800 text-sm">${s.name}</span>
                                <span class="text-slate-400 text-[10px]">(${s.domain})</span>
                            </div>
                            <div class="text-right flex flex-col items-end">
                                <span class="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-sm font-semibold">第 ${prefIndex + 1} 志願錄取</span>
                                <span class="text-[9px] text-slate-400 mt-0.5">配對權重值: ${s.currentMatchValue}分</span>
                            </div>
                        </div>
                    `;
                }).join('<div class="h-2"></div>');
            }

            const isFull = matchedStudents.length === profInfo.capacity;
            card.innerHTML = `
                <div>
                    <div class="flex justify-between items-start mb-4">
                        <div>
                            <h4 class="font-bold text-slate-900 text-base">${profName}</h4>
                            <span class="text-[10px] text-slate-400 block mt-0.5">主修: ${profInfo.major} | 專長: ${profInfo.expertise}</span>
                        </div>
                        <span class="text-xs ${isFull ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-slate-100 text-slate-600 border-slate-200'} border px-2.5 py-0.5 rounded-full font-semibold">
                            額度: ${matchedStudents.length} / ${profInfo.capacity}
                        </span>
                    </div>
                    <div class="space-y-1">${studentsHTML}</div>
                </div>
            `;
            resultGrid.appendChild(card);
        });
    }

    // ==========================================
    // 5. 頂層核心控制按鈕監聽
    // ==========================================
    
    // 開始執行穩定婚姻配對
    document.getElementById('btnMatch').addEventListener('click', () => {
        if (students.length === 0) {
            alert("目前名單上沒有學生，請先新增學生和選擇專題領域！");
            return;
        }
        
        // 🌟 核心修正：每次重新按下配對時，主動把所有人先標註重置為流標/自由身，讓新舊生一同參與新一輪計算
        students.forEach(s => s.matchResult = "流標");

        // 呼叫 algorithm.js 執行完整的 Gale-Shapley 全域配對計算
        const finalMatches = calculateGaleShapley(students, professorsData);

        // 將演算法最新運算出來的結果，回填覆蓋到學生的狀態中
        Object.keys(finalMatches).forEach(profName => {
            finalMatches[profName].forEach(s => {
                let matchedStudent = students.find(stud => stud.id === s.id);
                if (matchedStudent) {
                    const prefIndex = s.preferences.indexOf(profName);
                    matchedStudent.matchResult = `${profName} (第 ${prefIndex + 1} 志願)`;
                }
            });
        });

        // 將最終最新結果同步存入 LocalStorage 緩存並繪製畫面
        saveToLocalStorage(finalMatches);
        updateStatusUI();
        renderMatchingResults(finalMatches);
    });

    // 載入一鍵測試資料
    /*document.getElementById('btnDemoData').addEventListener('click', () => {
        students = [
            { id: "STU_TEST1", name: "王小明", domain: "遊戲開發", preferences: ["陳教授", "林教授", "張教授"], matchResult: null },
            { id: "STU_TEST2", name: "李美美", domain: "遊戲開發", preferences: ["陳教授", "李教授"], matchResult: null },
            { id: "STU_TEST3", name: "張大強", domain: "網站開發", preferences: ["李教授", "張教授", "林教授"], matchResult: null },
            { id: "STU_TEST4", name: "趙阿豪", domain: "AI應用",   preferences: ["張教授", "李教授"], matchResult: null },
            { id: "STU_TEST5", name: "孫同學", domain: "互動藝術", preferences: ["黃教授", "曾教授", "陳教授"], matchResult: null },
            { id: "STU_TEST6", name: "錢同學", domain: "遊戲開發", preferences: ["林教授", "陳教授"], matchResult: null }
        ];
        localStorage.removeItem('matching_system_results');
        document.getElementById('matchingResultBlock').classList.add('hidden');
        document.getElementById('emptyResultBlock').classList.remove('hidden');
        saveToLocalStorage();
        updateStatusUI();
    });

    // 清空重置系統按鈕
    document.getElementById('btnClearData').addEventListener('click', () => {
        students = [];
        localStorage.removeItem('matching_system_students');
        localStorage.removeItem('matching_system_results');
        document.getElementById('matchingResultBlock').classList.add('hidden');
        document.getElementById('emptyResultBlock').classList.remove('hidden');
        updateStatusUI();
    });*/

    // 初始化自動還原歷史存檔
    loadSavedData();
});