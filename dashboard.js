// State management
let allData = [];
let chartInstances = {
    monthlyTrend: null,
    subCatVolume: null,
    scatterSalesProfit: null,
    regionProfit: null
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
    fetchSalesData();
});

// 1. ARSITEKTUR DATA
async function fetchSalesData() {
    try {
        const response = await fetch('Sales_BY_Category_202606040914-1.json');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        allData = data;
        
        populateFilters();
        updateDashboard(); // Initial render
    } catch (error) {
        console.error("Error loading JSON data:", error);
        document.getElementById('aiContent').innerHTML = `<p class="text-pastel-pink">Gagal memuat data JSON. Pastikan file 'Sales_BY_Category_202606040914-1.json' tersedia dan formatnya benar.</p>`;
    }
}

function populateFilters() {
    const filters = {
        year: new Set(),
        category: new Set(),
        subCategory: new Set(),
        segment: new Set(),
        country: new Set()
    };

    allData.forEach(row => {
        if(row.OrderDate) {
            // Extract Year from "YYYY-MM-DD HH:MM:SS.MMM"
            const year = row.OrderDate.split('-')[0];
            if(year) filters.year.add(year);
        }
        if(row.Category) filters.category.add(row.Category);
        if(row.SubCategory) filters.subCategory.add(row.SubCategory);
        if(row.Segment) filters.segment.add(row.Segment);
        if(row.CountryRegion) filters.country.add(row.CountryRegion);
    });

    fillSelectOptions('filterYear', filters.year);
    fillSelectOptions('filterCategory', filters.category);
    fillSelectOptions('filterSubCategory', filters.subCategory);
    fillSelectOptions('filterSegment', filters.segment);
    fillSelectOptions('filterCountry', filters.country);
}

function fillSelectOptions(elementId, valuesSet) {
    const select = document.getElementById(elementId);
    // Sort values
    const sortedValues = Array.from(valuesSet).sort();
    sortedValues.forEach(val => {
        const option = document.createElement('option');
        option.value = val;
        option.textContent = val;
        option.className = "bg-slate-900 text-slate-100";
        select.appendChild(option);
    });
}

function updateDashboard() {
    // Get filter values
    const yearFilter = document.getElementById('filterYear').value;
    const categoryFilter = document.getElementById('filterCategory').value;
    const subCategoryFilter = document.getElementById('filterSubCategory').value;
    const segmentFilter = document.getElementById('filterSegment').value;
    const countryFilter = document.getElementById('filterCountry').value;

    // Apply Client-Side Filtering
    const filteredData = allData.filter(row => {
        const rowYear = row.OrderDate ? row.OrderDate.split('-')[0] : "";
        
        const matchYear = (yearFilter === 'All') || (rowYear === yearFilter);
        const matchCategory = (categoryFilter === 'All') || (row.Category === categoryFilter);
        const matchSubCategory = (subCategoryFilter === 'All') || (row.SubCategory === subCategoryFilter);
        const matchSegment = (segmentFilter === 'All') || (row.Segment === segmentFilter);
        const matchCountry = (countryFilter === 'All') || (row.CountryRegion === countryFilter);

        return matchYear && matchCategory && matchSubCategory && matchSegment && matchCountry;
    });

    updateKPIs(filteredData);
    const anomalies = typeof detectAllAnomalies === 'function' ? detectAllAnomalies(filteredData) : null;
    
    if (anomalies) {
        renderAnomaliesList(anomalies);
    }

    renderCharts(filteredData, anomalies);
    
    // Prepare data for AI & trigger
    const summaryData = prepareDataForAI(filteredData);
    triggerAIAnalysis(summaryData, anomalies);
}

// Render Anomalies to UI
function renderAnomaliesList(anomalies) {
    const container = document.getElementById('anomaly-list');
    if (!container) return;

    const items = [];
    anomalies.profitOutliers.forEach(a => {
        items.push(`<div class="p-3 bg-gray-900 rounded border-l-4 ${a.severity === 'severe' ? 'border-red-500' : 'border-amber-500'}">
            <strong>Profit Margin Anomali: ${a.name}</strong><br>
            <span class="text-xs text-gray-400">margin ${a.margin}% | Z-score ${a.zScore} | ${a.direction === 'low' ? 'Jauh di bawah' : 'Jauh di atas'} rata-rata</span>
        </div>`);
    });
    anomalies.momSpikes.forEach(a => {
        items.push(`<div class="p-3 bg-gray-900 rounded border-l-4 ${a.severity === 'severe' ? 'border-red-500' : 'border-amber-500'}">
            <strong>Revenue ${a.direction === 'drop' ? 'Turun' : 'Naik'} Drastis: ${a.month}</strong><br>
            <span class="text-xs text-gray-400">${a.changePct}% MoM | $${Number(a.current).toLocaleString()} vs $${Number(a.previous).toLocaleString()} bulan lalu</span>
        </div>`);
    });
    const iqrSubcats = anomalies.iqrOutliers?.bySubcat || [];
    iqrSubcats.forEach(a => {
        items.push(`<div class="p-3 bg-gray-900 rounded border-l-4 ${a.severity === 'warning' ? 'border-amber-500' : 'border-sky-500'}">
            <strong>Distribusi Tidak Normal: ${a.subcat}</strong><br>
            <span class="text-xs text-gray-400">${a.count} transaksi outlier | rata-rata $${Number(a.avgSales).toLocaleString()}</span>
        </div>`);
    });

    if (items.length === 0) {
        container.innerHTML = '<p class="text-sm text-gray-400">Tidak ada anomali signifikan terdeteksi.</p>';
    } else {
        container.innerHTML = items.join('');
    }
}

// 2. TAMPILAN INTERAKTIF & KPI
function updateKPIs(data) {
    const metrics = data.reduce((acc, row) => {
        acc.sales += parseFloat(row.Sales) || 0;
        acc.profit += parseFloat(row.Profit) || 0;
        acc.qty += parseInt(row.Qty) || 0;
        return acc;
    }, { sales: 0, profit: 0, qty: 0 });

    const profitMargin = metrics.sales !== 0 ? (metrics.profit / metrics.sales) * 100 : 0;

    // Formatters
    const currencyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const numberFormatter = new Intl.NumberFormat('en-US');

    // Update DOM
    document.getElementById('kpiSales').textContent = currencyFormatter.format(metrics.sales);
    document.getElementById('kpiQty').textContent = numberFormatter.format(metrics.qty);
    
    const profitEl = document.getElementById('kpiProfit');
    profitEl.textContent = currencyFormatter.format(metrics.profit);
    
    // Profit color logic
    profitEl.classList.remove('text-white', 'text-pastel-pink', 'text-pastel-lime');
    if (metrics.profit < 0) {
        profitEl.classList.add('text-pastel-pink');
    } else {
        profitEl.classList.add('text-pastel-lime');
    }

    const marginEl = document.getElementById('kpiMargin');
    marginEl.textContent = profitMargin.toFixed(2) + "%";
    marginEl.classList.remove('text-white', 'text-pastel-pink', 'text-pastel-lime');
    if (profitMargin < 0) {
        marginEl.classList.add('text-pastel-pink');
    } else {
        marginEl.classList.add('text-pastel-lime');
    }
}

// 3. VISUALISASI GRAFIK
// Konfigurasi default Chart.js untuk tema gelap/glassmorphism
Chart.defaults.color = '#94a3b8'; // text-slate-400
Chart.defaults.font.family = "'Inter', sans-serif";

function renderCharts(data, anomalies = null) {
    // Destroy existing charts
    if (chartInstances.monthlyTrend) chartInstances.monthlyTrend.destroy();
    if (chartInstances.subCatVolume) chartInstances.subCatVolume.destroy();
    if (chartInstances.scatterSalesProfit) chartInstances.scatterSalesProfit.destroy();
    if (chartInstances.regionProfit) chartInstances.regionProfit.destroy();

    // Prepare Chart 1 Data (Monthly Trend)
    const monthlyData = {};
    data.forEach(row => {
        if (row.OrderDate) {
            // Get YYYY-MM
            const monthKey = row.OrderDate.substring(0, 7);
            if (!monthlyData[monthKey]) {
                monthlyData[monthKey] = { sales: 0, profit: 0 };
            }
            monthlyData[monthKey].sales += parseFloat(row.Sales) || 0;
            monthlyData[monthKey].profit += parseFloat(row.Profit) || 0;
        }
    });

    // Sort chronologically
    const sortedMonths = Object.keys(monthlyData).sort();
    const trendLabels = sortedMonths;
    const trendSales = sortedMonths.map(m => monthlyData[m].sales);
    const trendProfit = sortedMonths.map(m => monthlyData[m].profit);

    // Chart 1: Line/Area
    const ctxTrend = document.getElementById('monthlyTrendChart').getContext('2d');
    chartInstances.monthlyTrend = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: trendLabels,
            datasets: [
                {
                    label: 'Sales ($)',
                    data: trendSales,
                    borderColor: '#a8e6cf', // cyan-400
                    backgroundColor: 'rgba(34, 211, 238, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4, // Membuat kurva melengkung (smooth)
                    pointBackgroundColor: '#a8e6cf',
                    pointBorderColor: '#fff',
                    pointHoverRadius: 6,
                    yAxisID: 'y'
                }, {
                    label: 'Profit ($)',
                    data: trendProfit,
                    borderColor: '#a4c8f0', // indigo-400
                    backgroundColor: 'rgba(129, 140, 248, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#a4c8f0',
                    pointBorderColor: '#fff',
                    pointHoverRadius: 6,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
                tooltip: { backgroundColor: 'rgba(15, 23, 42, 0.9)', titleColor: '#fff', padding: 12 }
            },
            scales: {
                x: { 
                    grid: { display: false, drawBorder: false } 
                },
                y: { 
                    type: 'linear', display: true, position: 'left',
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false }
                },
                y1: { 
                    type: 'linear', display: true, position: 'right', 
                    grid: { drawOnChartArea: false, drawBorder: false }
                }
            }
        }
    });

    // Prepare Chart 2 Data (Sub-Category Volume)
    const subCatData = {};
    data.forEach(row => {
        if (row.SubCategory) {
            if (!subCatData[row.SubCategory]) {
                subCatData[row.SubCategory] = 0;
            }
            subCatData[row.SubCategory] += parseFloat(row.Sales) || 0;
        }
    });

    // Sort descending by sales
    const sortedSubCats = Object.entries(subCatData)
        .sort((a, b) => b[1] - a[1]);
    
    const subCatLabels = sortedSubCats.map(item => item[0]);
    const subCatSales = sortedSubCats.map(item => item[1]);

    // Anomaly Coloring for Bar Chart
    const barColors = subCatLabels.map(label => {
        if (!anomalies) return '#a4c8f0'; // indigo-500
        const outlier = anomalies.profitOutliers.find(a => a.name === label);
        if (outlier && outlier.severity === 'severe') return '#ffaaa5'; // rose-500
        if (outlier && outlier.severity === 'warning') return '#ffd3b6'; // amber-500
        return '#a4c8f0'; // Default
    });

    // Chart 2: Bar
    const ctxSubCat = document.getElementById('subCatVolumeChart').getContext('2d');
    chartInstances.subCatVolume = new Chart(ctxSubCat, {
        type: 'bar',
        data: {
            labels: subCatLabels,
            datasets: [{
                label: 'Sales Volume ($)',
                data: subCatSales,
                backgroundColor: barColors,
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            indexAxis: 'y', // Restore horizontal bar chart
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: 'rgba(15, 23, 42, 0.9)', padding: 12 }
            },
            scales: {
                x: { 
                    grid: { display: false, drawBorder: false } 
                },
                y: { 
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false }
                }
            }
        }
    });

    // Chart 3: Scatter Plot (Sales vs Profit)
    const scatterDataAgg = {};
    data.forEach(row => {
        const key = row.SubCategory || "Unknown";
        if (!scatterDataAgg[key]) {
            scatterDataAgg[key] = { sales: 0, profit: 0 };
        }
        scatterDataAgg[key].sales += parseFloat(row.Sales) || 0;
        scatterDataAgg[key].profit += parseFloat(row.Profit) || 0;
    });
    
    const scatterPoints = Object.keys(scatterDataAgg).map(key => ({
        x: scatterDataAgg[key].sales,
        y: scatterDataAgg[key].profit,
        label: key
    }));

    const ctxScatter = document.getElementById('scatterSalesProfitChart').getContext('2d');
    chartInstances.scatterSalesProfit = new Chart(ctxScatter, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Sales vs Profit (by Sub-Category)',
                data: scatterPoints,
                backgroundColor: 'rgba(168, 230, 207, 0.6)',
                borderColor: '#a8e6cf',
                pointRadius: 8,
                pointHoverRadius: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    callbacks: {
                        label: function(context) {
                            const pt = context.raw;
                            return `${pt.label}: Sales $${pt.x.toFixed(0)}, Profit $${pt.y.toFixed(0)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Sales ($)', color: '#94a3b8' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false }
                },
                y: {
                    title: { display: true, text: 'Profit ($)', color: '#94a3b8' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false }
                }
            }
        }
    });

    // Chart 4: Profitability by Region
    const regionData = {};
    data.forEach(row => {
        const region = row.CountryRegion || "Unknown";
        if (!regionData[region]) {
            regionData[region] = 0;
        }
        regionData[region] += parseFloat(row.Profit) || 0;
    });

    const sortedRegions = Object.entries(regionData).sort((a, b) => b[1] - a[1]);
    const regionLabels = sortedRegions.map(item => item[0]);
    const regionProfits = sortedRegions.map(item => item[1]);
    
    const regionColors = regionProfits.map(p => p >= 0 ? '#dcedc1' : '#ffaaa5');

    const ctxRegion = document.getElementById('regionProfitChart').getContext('2d');
    chartInstances.regionProfit = new Chart(ctxRegion, {
        type: 'bar',
        data: {
            labels: regionLabels,
            datasets: [{
                label: 'Profit ($)',
                data: regionProfits,
                backgroundColor: regionColors,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: 'rgba(15, 23, 42, 0.9)' }
            },
            scales: {
                x: {
                    grid: { display: false, drawBorder: false }
                },
                y: {
                    title: { display: true, text: 'Profit ($)', color: '#94a3b8' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false }
                }
            }
        }
    });
}

// 4. INTEGRASI API (Dinamic via config.js)

function prepareDataForAI(data) {
    // Recalculate basic aggregates for the AI to analyze
    const metrics = data.reduce((acc, row) => {
        acc.sales += parseFloat(row.Sales) || 0;
        acc.profit += parseFloat(row.Profit) || 0;
        acc.qty += parseInt(row.Qty) || 0;
        return acc;
    }, { sales: 0, profit: 0, qty: 0 });

    const profitMargin = metrics.sales !== 0 ? ((metrics.profit / metrics.sales) * 100).toFixed(2) : 0;

    // Top 3 Sub-categories
    const subCatData = {};
    data.forEach(row => {
        if (row.SubCategory) {
            subCatData[row.SubCategory] = (subCatData[row.SubCategory] || 0) + (parseFloat(row.Sales) || 0);
        }
    });
    const top3SubCats = Object.entries(subCatData)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(item => `${item[0]} ($${item[1].toFixed(0)})`)
        .join(', ');

    // Kategorisasi untuk storyEngine
    const byCategory = {};
    data.forEach(d => {
        const cat = d.Category || d.category || 'Unknown';
        if (!byCategory[cat]) byCategory[cat] = { sales: 0, profit: 0 };
        byCategory[cat].sales += parseFloat(d.Sales || d.sales || 0);
        byCategory[cat].profit += parseFloat(d.Profit || d.profit || 0);
    });

    const categoriesArray = Object.entries(byCategory).map(([cat, v]) => ({
        category: cat,
        sales: v.sales,
        profit: v.profit,
        margin: v.sales > 0 ? (v.profit / v.sales * 100).toFixed(1) : 0
    }));
    
    // Calculate total orders
    const totalOrders = data.length;

    return {
        totalSales: metrics.sales.toFixed(2),
        totalProfit: metrics.profit.toFixed(2),
        overallMargin: profitMargin,
        totalQty: metrics.qty,
        totalOrders: totalOrders,
        categories: categoriesArray,
        top3SubCategories: top3SubCats || "N/A"
    };
}

let aiAbortController = null;
let chatHistory = [];

async function triggerAIAnalysis(summaryData, anomalies) {
    const aiChatArea = document.getElementById('aiChatArea');
    const aiLoading = document.getElementById('aiLoading');

    // Karena menggunakan Vercel Proxy, kita asumsikan Key sudah diset di Environment Variables Vercel.

    // Cancel previous request if any
    if (aiAbortController) {
        aiAbortController.abort();
    }
    aiAbortController = new AbortController();

    // UI State
    aiChatArea.innerHTML = '';
    aiChatArea.appendChild(aiLoading);
    aiLoading.classList.remove('hidden');

    // Update UI Loading States for Narrative & SCR
    const titleEl = document.getElementById('narrative-title');
    if (titleEl) titleEl.textContent = "Menghasilkan Judul Naratif...";
    
    document.getElementById('setup-text').textContent = "Memuat...";
    document.getElementById('conflict-text').textContent = "Memuat...";
    document.getElementById('resolution-text').textContent = "Memuat...";

    // 1. Panggil Story Engine (Setup, Conflict, Resolution & Title) secara paralel
    if (typeof generateTitle === 'function' && anomalies) {
        Promise.allSettled([
            generateTitle(summaryData, anomalies),
            generateStory(summaryData, anomalies)
        ]).then(([titleRes, storyRes]) => {
            if (titleRes.status === 'fulfilled' && titleEl) {
                titleEl.textContent = titleRes.value.trim();
            }
            if (storyRes.status === 'fulfilled') {
                const scr = parseStoryResponse(storyRes.value);
                document.getElementById('setup-text').textContent = scr.setup || "Gagal memuat setup";
                document.getElementById('conflict-text').textContent = scr.conflict || "Gagal memuat conflict";
                document.getElementById('resolution-text').textContent = scr.resolution || "Gagal memuat resolution";
            }
        });

        // AI Narration for alerts
        const narrationOutput = document.getElementById('ai-narration-output');
        if (narrationOutput && typeof narrateAllAlerts === 'function') {
            narrationOutput.classList.remove('hidden');
            narrationOutput.innerHTML = `<p class="animate-pulse">Menulis narasi peringatan...</p>`;
            narrateAllAlerts(anomalies).then(narration => {
                narrationOutput.innerHTML = narration.split('\n').filter(l => l.trim()).map(l => `<p>${l}</p>`).join('');
            }).catch(e => {
                narrationOutput.innerHTML = `<p class="text-pastel-pink">Gagal menulis narasi: ${e.message}</p>`;
            });
        }
    }
    
    // Initialize Chat History
    chatHistory = [
        {
            role: 'system',
            content: `Anda adalah seorang Business Intelligence Expert. Analisis ringkasan performa penjualan berikut dan berikan insight eksekutif yang tajam, profesional, dan actionable.
            
Data Ringkasan:
- Total Sales: $${summaryData.totalSales}
- Total Profit: $${summaryData.totalProfit}
- Profit Margin: ${summaryData.overallMargin}%
- Total Quantity Sold: ${summaryData.totalQty}
- Top 3 Sub-Categories: ${summaryData.top3SubCategories}

ATURAN KETAT:
Anda HANYA boleh menjawab pertanyaan yang berkaitan dengan data penjualan, metrik, anomali, atau konteks dashboard ini. Jika pengguna bertanya tentang topik di luar ini, Anda HARUS menolak dengan sopan dan mengingatkan mereka bahwa Anda hanya dapat membantu dengan analisis data dashboard Superstore.

Instruksi Format Penting:
1. Kembalikan respons dalam format HTML langsung murni (TANPA bungkus markdown seperti \`\`\`html).
2. Jangan gunakan tag <html> atau <body>.
3. Buat maksimal 3 poin utama. Gunakan tag <h4> untuk judul setiap poin.
4. Gunakan tag <ul> dan <li> untuk penjelasan di bawah judul agar mudah dibaca (jangan gunakan paragraf panjang).
5. Gunakan tag <strong class="text-white font-bold"> untuk menonjolkan angka atau metrik penting.`
        }
    ];

    try {
        let prompt = "Berikan ringkasan eksekutif awal. Buat maksimal 3 poin utama.";
        let aiResponseHtml = await callAIChat(chatHistory, prompt);
        
        // Clean up potential markdown wrappers just in case the model ignores instruction
        aiResponseHtml = aiResponseHtml.replace(/^```html\s*/i, '').replace(/```\s*$/i, '');

        chatHistory.push({ role: 'user', content: prompt });
        chatHistory.push({ role: 'assistant', content: aiResponseHtml });

        aiLoading.classList.add('hidden');
        appendMessage('assistant', aiResponseHtml);
    } catch (error) {
        if (error.name === 'AbortError') return; // Ignore aborted requests
        console.error("AI API Error:", error);
        aiLoading.classList.add('hidden');
        aiChatArea.innerHTML = `<p class="text-pastel-red">Gagal mengambil analisis AI: ${error.message}</p>`;
    }
}

async function sendChatMessage() {
    const inputEl = document.getElementById('aiChatInput');
    const message = inputEl.value.trim();
    if (!message) return;
    
    inputEl.value = '';
    appendMessage('user', message);
    
    const loadingId = 'loading-' + Date.now();
    appendMessage('assistant', `<div id="${loadingId}" class="flex items-center gap-2 text-pastel-green"><div class="w-4 h-4 border-2 border-pastel-green/20 border-t-pastel-green rounded-full animate-spin"></div> Berpikir...</div>`);
    scrollToBottom();
    
    try {
        let responseHtml = await callAIChat(chatHistory, message);
        responseHtml = responseHtml.replace(/^```html\s*/i, '').replace(/```\s*$/i, '');
        
        chatHistory.push({ role: 'user', content: message });
        chatHistory.push({ role: 'assistant', content: responseHtml });
        
        document.getElementById(loadingId).parentElement.innerHTML = responseHtml;
        scrollToBottom();
    } catch (e) {
        document.getElementById(loadingId).parentElement.innerHTML = `<span class="text-pastel-red">Error: ${e.message}</span>`;
    }
}

function appendMessage(role, content) {
    const aiChatArea = document.getElementById('aiChatArea');
    const msgDiv = document.createElement('div');
    
    if (role === 'user') {
        msgDiv.className = `p-4 rounded-xl max-w-[85%] bg-pastel-blue/20 self-end ml-auto text-white prose prose-invert text-sm leading-relaxed mb-4`;
    } else {
        msgDiv.className = `p-4 rounded-xl max-w-[85%] glass-card self-start text-slate-200 prose prose-invert prose-h4:text-pastel-green prose-h4:mt-0 prose-ul:mt-2 prose-li:marker:text-pastel-green text-sm leading-relaxed mb-4`;
    }
    
    msgDiv.innerHTML = content;
    aiChatArea.appendChild(msgDiv);
    scrollToBottom();
}

function scrollToBottom() {
    const area = document.getElementById('aiChatArea');
    area.scrollTop = area.scrollHeight;
}
