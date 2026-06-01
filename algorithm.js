/**
 * ==========================================================================
 * 基於專題符合度與志願權重加權之 Gale-Shapley 穩定配對演算法
 * ==========================================================================
 * 核心處理流程：
 * 1. 學生帶著他手動排序好的教授志願清單，依序向各個教授提出指導申請。
 * 2. 當學生向某位教授申請時，演算法會動態計算出該生對該教授的「綜合配對指數」：
 * 公式：(專題符合度分數 * 70) + (學生志願權重分數 * 30)
 * 3. 教授端收到申請後，若名額未滿則暫時接受；若名額已滿，則比較目前名單中「綜合配對指數」最低的舊生。
 * 若新生的配對指數更高，則汰換掉舊生，被踢出的舊生回到隊列中，繼續申請他的下一個志願。
 */

function calculateGaleShapley(studentsList, professorsConfig) {
    // 1. 初始化每位教授的錄取名單桶（一開始都為空陣列）
    let profMatches = {};

    // 先把所有教授的名字從配置中抽取出來，建立一個空的配對桶映射
    Object.keys(professorsConfig).forEach(profName => {
        profMatches[profName] = [];
    });

    // 2. 建立待配對學生的活動隊列
    // currentPrefIndex: 0 代表目前正在向該學生的「第一志願」教授嘗試申請
    // 當學生被拒絕後，currentPrefIndex 會自動加 1，讓他在下一輪嘗試申請他的「第二志願」教授，以此類推
    let freeStudents = studentsList.map(s => ({
        ...s,
        currentPrefIndex: 0 // 從第一志願開始嘗試申請
    }));

    // 迭代計數器：用來追蹤演算法的執行輪數，確保在極端情況下能夠適時終止，避免無限迴圈
    let iterations = 0;
    // 設定安全界線，防止極端資料導致程式陷入死迴圈
    // 理論上，Gale-Shapley 演算法的時間複雜度為 O(n*m)，其中 n 是學生數量，m 是教授數量
    const maxIterations = freeStudents.length * Object.keys(professorsConfig).length * 10;

    // 3. 開始執行 Gale-Shapley 穩定婚姻主迴圈
    // 只要還有學生在隊列中，且迭代次數未超過安全界線，就持續進行配對嘗試
    while (freeStudents.length > 0 && iterations < maxIterations) {
        iterations++; // 每進入一次迴圈就增加一次迭代計數
        let student = freeStudents.shift(); // 彈出隊列最前方的學生

        // 如果學生的志願索引已經超出了他所填寫的志願總數，代表該生所有填寫的志願都被拒絕了，遺憾流標
        if (student.currentPrefIndex >= student.preferences.length) {
            continue;
        }

        // 取得目前這一輪學生想要申請的教授名稱，以及該教授的專業背景資訊
        let targetProfName = student.preferences[student.currentPrefIndex];
        let profInfo = professorsConfig[targetProfName];

        // --- 核心：動態計算綜合配對指數 (Match Value) ---
        
        // A. 計算「專題符合度分數」(滿分 100)：專題領域與教授個人專長完全一致給 100 分，否則 0 分
        let matchScore = (student.domain === profInfo.expertise) ? 100 : 0;
        
        // B. 計算「學生志願權重分數」(滿分 100)：第一志願 100 分，第二志願 90 分，第三志願 80 分，依此類推
        let preferenceScore = Math.max(0, 100 - (student.currentPrefIndex * 10));
        
        // C. 套用自訂公式：專題符合度 × 70 + 學生志願權重 × 30
        let matchValue = (matchScore * 0.7) + (preferenceScore * 0.3);

        // 將計算出來的即時加權配對值，暫時綁定在該學生物件上，方便教授進行排序與比較
        student.currentMatchValue = matchValue;

        // 取得該教授目前的暫時錄取清單與招生上限
        let currentAcceptedList = profMatches[targetProfName];
        let maxCapacity = profInfo.capacity;

        // 情況 A：教授名額尚未招滿 -> 直接暫時錄取該學生
        if (currentAcceptedList.length < maxCapacity) {
            currentAcceptedList.push(student);
            // 依據「綜合配對指數」由高到低（降序）排序，方便滿額時直接淘汰末位
            currentAcceptedList.sort((a, b) => b.currentMatchValue - a.currentMatchValue);
        } 
        // 情況 B：教授名額已滿 -> 觸發競爭與汰換機制
        else {
            // 錄取名單中最後一個元素即為目前在線「綜合配對指數」最低的舊生
            let lowestStudentInList = currentAcceptedList[currentAcceptedList.length - 1];

            // 比較新生的配對指數是否高於名單內最差的舊生
            if (student.currentMatchValue > lowestStudentInList.currentMatchValue) {
                // 新生的加權綜合表現更好！教授決定淘汰目前名單中配對指數最低的舊生
                // 直接替換掉末位的舊生，讓新生進入該教授的錄取名單
                currentAcceptedList[currentAcceptedList.length - 1] = student;
                
                // 被踢出的舊生志願序退後一位 (往他的下一個志願看)，並重新放回待配對隊列
                lowestStudentInList.currentPrefIndex++;
                freeStudents.push(lowestStudentInList);

                // 重新對教授的學生清單進行降序排序
                currentAcceptedList.sort((a, b) => b.currentMatchValue - a.currentMatchValue);
            }
            else {
                // 新申請的學生加權分數沒有比較高，直接被該教授拒絕
                // 學生志願序退後一位，放回隊列，在後續循環中嘗試申請他的下一個志願老師
                student.currentPrefIndex++;
                freeStudents.push(student);
            }
        }
    }

    // 4. 回傳最終收斂完成的教授配對桶映射結果
    return profMatches;
}