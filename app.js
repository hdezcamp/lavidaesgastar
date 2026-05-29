(() => {
	// Categories obligatòries (exactes)
	const CATEGORIES = [
		"Supermercat",
		"Oci",
		"Cosmetica i estètica",
		"Roba i complements",
		"Transport",
		"SJD",
		"Gimnàs",
		"Telèfon, TV, Internet",
		"Lloguer",
		"COIB",
	]

	const STORAGE_KEY = "ada_finance_v1"

	const $ = (id) => document.getElementById(id)
	const fmtEUR = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" })

	function showToast(msg){
		const t = $("toast")
		t.textContent = msg
		t.classList.add("show")
		clearTimeout(showToast._timer)
		showToast._timer = setTimeout(() => t.classList.remove("show"), 2200)
	}

	function todayISO(){
		const d = new Date()
		const off = d.getTimezoneOffset()
		const local = new Date(d.getTime() - off*60*1000)
		return local.toISOString().slice(0,10)
	}
	function monthISO(dateISO){
		return dateISO.slice(0,7)
	}
	function thisMonthISO(){
		return todayISO().slice(0,7)
	}

	function parseAmount(raw){
		if(raw == null) return null
		const s = String(raw).trim()
		if(!s) return null
		// accept 12,34 or 12.34
		const normalized = s.replace(/\./g, "").replace(/,/g, ".")
		const n = Number(normalized)
		if(!Number.isFinite(n)) return null
		return Math.round(n * 100) / 100
	}

	function loadState(){
		try{
			const raw = localStorage.getItem(STORAGE_KEY)
			if(!raw) return { version:1, items:[] }
			const obj = JSON.parse(raw)
			if(!obj || obj.version !== 1 || !Array.isArray(obj.items)) return { version:1, items:[] }
			return obj
		}catch{ return { version:1, items:[] } }
	}
	function saveState(state){
		localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
	}

	function uuid(){
		// small UUID-like id
		return "m_" + Math.random().toString(16).slice(2) + "_" + Date.now().toString(16)
	}

	function setCategoryOptions(selectEl, includeAll=false){
		selectEl.innerHTML = ""
		if(includeAll){
			const optAll = document.createElement("option")
			optAll.value = "all"
			optAll.textContent = "Totes"
			selectEl.appendChild(optAll)
		}
		for(const c of CATEGORIES){
			const opt = document.createElement("option")
			opt.value = c
			opt.textContent = c
			selectEl.appendChild(opt)
		}
	}

	function getItemsSorted(state){
		return [...state.items].sort((a,b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
	}

	function filterItems(state, { month=null, type="all", category="all" } = {}){
		return getItemsSorted(state).filter(it => {
			if(month && monthISO(it.date) !== month) return false
			if(type !== "all" && it.type !== type) return false
			if(category !== "all" && it.category !== category) return false
			return true
		})
	}

	function totalsByMonth(state){
		// returns map month -> {income, expense}
		const map = new Map()
		for(const it of state.items){
			const m = monthISO(it.date)
			if(!map.has(m)) map.set(m, { income:0, expense:0 })
			const row = map.get(m)
			row[it.type] += it.amount
		}
		return map
	}

	function totalsByCategoryForMonth(state, month){
		const byCat = new Map()
		for(const c of CATEGORIES){ byCat.set(c, { income:0, expense:0 }) }
		for(const it of state.items){
			if(monthISO(it.date) !== month) continue
			if(!byCat.has(it.category)) byCat.set(it.category, { income:0, expense:0 })
			byCat.get(it.category)[it.type] += it.amount
		}
		return byCat
	}

		function renderMonthByCatStack(byCat){
		const wrap = $("stackMonthByCat")
		if(!wrap) return
		wrap.innerHTML = ""
		for(const c of CATEGORIES){
			const v = byCat.get(c) || { income:0, expense:0 }
			const bal = v.income - v.expense
			const card = document.createElement("div")
			card.className = "stack-card"
			card.innerHTML = `
				<div class="stack-top">
					<div>
						<div class="stack-title">${c}</div>
						<div class="stack-sub">Totals del mes</div>
					</div>
					<span class="badge"><span class="dot"></span>Categoria</span>
				</div>
				<div class="stack-grid">
					<div class="stack-metric"><div class="m-label">Ingressos</div><div class="m-value">${fmtEUR.format(v.income)}</div></div>
					<div class="stack-metric"><div class="m-label">Despeses</div><div class="m-value">${fmtEUR.format(v.expense)}</div></div>
					<div class="stack-metric" style="grid-column:1 / -1"><div class="m-label">Balanç</div><div class="m-value">${fmtEUR.format(bal)}</div></div>
				</div>
			`
			wrap.appendChild(card)
		}
	}

	function renderHistoryStack(items){
		const wrap = $("stackHistory")
		if(!wrap) return
		wrap.innerHTML = ""
		if(items.length===0){
			wrap.innerHTML = `<div class="stack-card muted">Cap moviment amb aquests filtres.</div>`
			return
		}
		for(const it of items){
			const amount = it.type === "income" ? it.amount : -it.amount
			const badge = it.type === "income"
				? `<span class="badge"><span class="dot income"></span>Ingrés</span>`
				: `<span class="badge"><span class="dot expense"></span>Despesa</span>`
			const card = document.createElement("div")
			card.className = "stack-card"
			card.innerHTML = `
				<div class="stack-top">
					<div>
						<div class="stack-title">${it.category}</div>
						<div class="stack-sub">${it.date}${it.note ? ' · ' + escapeHtml(it.note) : ''}</div>
					</div>
					<div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px">
						${badge}
						<div style="font-family:var(--mono); font-weight:750">${fmtEUR.format(amount)}</div>
					</div>
				</div>
				<div style="margin-top:10px">
					<button class="btn-small btn-danger" style="width:100%" data-del="${it.id}">Eliminar</button>
				</div>
			`
			wrap.appendChild(card)
		}
	}

	function renderStatsByCatStack(byCat){
		const wrap = $("stackStatsByCat")
		if(!wrap) return
		wrap.innerHTML = ""
		for(const c of CATEGORIES){
			const v = byCat.get(c) || { income:0, expense:0 }
			const bal = v.income - v.expense
			const card = document.createElement("div")
			card.className = "stack-card"
			card.innerHTML = `
				<div class="stack-top">
					<div>
						<div class="stack-title">${c}</div>
						<div class="stack-sub">Totals del mes seleccionat</div>
					</div>
				</div>
				<div class="stack-grid">
					<div class="stack-metric"><div class="m-label">Ingressos</div><div class="m-value">${fmtEUR.format(v.income)}</div></div>
					<div class="stack-metric"><div class="m-label">Despeses</div><div class="m-value">${fmtEUR.format(v.expense)}</div></div>
					<div class="stack-metric" style="grid-column:1 / -1"><div class="m-label">Balanç</div><div class="m-value">${fmtEUR.format(bal)}</div></div>
				</div>
			`
			wrap.appendChild(card)
		}
	}

function renderMonthSummary(state){
		const month = $("monthPicker").value || thisMonthISO()
		$("monthPicker").value = month

		const byCat = totalsByCategoryForMonth(state, month)
		renderMonthByCatStack(byCat)
		let totalIncome = 0
		let totalExpense = 0
		for(const [_,v] of byCat){ totalIncome += v.income; totalExpense += v.expense }
		$("kpiIncome").textContent = fmtEUR.format(totalIncome)
		$("kpiExpense").textContent = fmtEUR.format(totalExpense)
		const net = totalIncome - totalExpense
		$("kpiNet").textContent = fmtEUR.format(net)
		$("kpiNet").classList.toggle("positive", net >= 0)
		$("kpiNet").classList.toggle("negative", net < 0)

		// Avís quan el balanç baixa de -1800 €
		if(net < -1800){
			showToast("Avís: balanç per sota de -1.800 € (" + fmtEUR.format(net) + ")")
		}

		const tbody = $("tbodyMonthByCat")
		tbody.innerHTML = ""
		for(const c of CATEGORIES){
			const v = byCat.get(c) || { income:0, expense:0 }
			const tr = document.createElement("tr")
			const bal = v.income - v.expense
			tr.innerHTML = `
				<td>${c}</td>
				<td>${fmtEUR.format(v.income)}</td>
				<td>${fmtEUR.format(v.expense)}</td>
				<td>${fmtEUR.format(bal)}</td>
			`
			tbody.appendChild(tr)
		}
	}

	function renderHistory(state){
		const month = $("historyMonth").value || null
		const type = $("historyType").value
		const category = $("historyCategory").value

		const items = filterItems(state, { month, type, category })
		renderHistoryStack(items)
		const tbody = $("tbodyHistory")
		tbody.innerHTML = ""

		if(items.length === 0){
			const tr = document.createElement("tr")
			tr.innerHTML = `<td colspan="6" class="muted">Cap moviment amb aquests filtres.</td>`
			tbody.appendChild(tr)
			return
		}

		for(const it of items){
			const tr = document.createElement("tr")
			const badge = it.type === "income"
				? `<span class="badge"><span class="dot income"></span>Ingrés</span>`
				: `<span class="badge"><span class="dot expense"></span>Despesa</span>`
			const amount = it.type === "income" ? it.amount : -it.amount
			tr.innerHTML = `
				<td>${it.date}</td>
				<td>${badge}</td>
				<td>${it.category}</td>
				<td>${it.note ? escapeHtml(it.note) : ""}</td>
				<td style="text-align:right; font-family:var(--mono)">${fmtEUR.format(amount)}</td>
				<td>
					<div class="actions">
						<button class="btn-small btn-danger" data-del="${it.id}">Eliminar</button>
					</div>
				</td>
			`
			tbody.appendChild(tr)
		}
	}

	function renderStats(state){
		const monthMap = totalsByMonth(state)
		const months = [...monthMap.keys()].sort((a,b)=>b.localeCompare(a))
		const tbody = $("tbodyMonths")
		tbody.innerHTML = ""

		if(months.length === 0){
			const tr = document.createElement("tr")
			tr.innerHTML = `<td colspan="4" class="muted">Encara no hi ha dades.</td>`
			tbody.appendChild(tr)
		}else{
			for(const m of months){
				const v = monthMap.get(m)
				const net = v.income - v.expense
				const tr = document.createElement("tr")
				tr.innerHTML = `
					<td><button class="btn-small btn-secondary" data-pick-month="${m}" style="width:auto">${m}</button></td>
					<td>${fmtEUR.format(v.income)}</td>
					<td>${fmtEUR.format(v.expense)}</td>
					<td>${fmtEUR.format(net)}</td>
				`
				tbody.appendChild(tr)
			}
		}

		const selected = $("statsMonth").value || thisMonthISO()
		$("statsMonth").value = selected
		renderStatsByCategory(state, selected)
	}

	function renderStatsByCategory(state, month){
		const byCat = totalsByCategoryForMonth(state, month)
		renderStatsByCatStack(byCat)
		const tbody = $("tbodyStatsByCat")
		tbody.innerHTML = ""
		for(const c of CATEGORIES){
			const v = byCat.get(c) || { income:0, expense:0 }
			const bal = v.income - v.expense
			const tr = document.createElement("tr")
			tr.innerHTML = `
				<td>${c}</td>
				<td>${fmtEUR.format(v.income)}</td>
				<td>${fmtEUR.format(v.expense)}</td>
				<td>${fmtEUR.format(bal)}</td>
			`
			tbody.appendChild(tr)
		}
	}

	function escapeHtml(s){
		return String(s)
			.replaceAll("&","&amp;")
			.replaceAll("<","&lt;")
			.replaceAll(">","&gt;")
			.replaceAll('"',"&quot;")
			.replaceAll("'","&#039;")
	}

	function renderAll(){
		const state = loadState()
		renderMonthSummary(state)
		renderHistory(state)
		renderStats(state)
	}

	function addItem(){
		const type = $("type").value
		const date = $("date").value
		const category = $("category").value
		const amount = parseAmount($("amount").value)
		const note = $("note").value.trim()

		if(!date){ showToast("Selecciona una data"); return }
		if(!CATEGORIES.includes(category)){ showToast("Categoria no vàlida"); return }
		if(amount == null || amount <= 0){ showToast("Import no vàlid"); return }

		const state = loadState()
		state.items.push({
			id: uuid(),
			type,
			date,
			category,
			amount,
			note: note || "",
			createdAt: new Date().toISOString(),
		})
		saveState(state)
		$("amount").value = ""
		$("note").value = ""
		showToast("Moviment afegit")
		renderAll()
	}

	function deleteItem(id){
		const state = loadState()
		const before = state.items.length
		state.items = state.items.filter(it => it.id !== id)
		if(state.items.length !== before){
			saveState(state)
			showToast("Moviment eliminat")
			renderAll()
		}
	}

	function exportJSON(){
		const state = loadState()
		const payload = JSON.stringify(state, null, 2)
		// mobile-friendly: use share/download via blob
		const blob = new Blob([payload], { type:"application/json" })
		const url = URL.createObjectURL(blob)
		const a = document.createElement("a")
		a.href = url
		a.download = `despeses-ingressos_${new Date().toISOString().slice(0,10)}.json`
		a.click()
		URL.revokeObjectURL(url)
		showToast("JSON exportat")
	}

	function beginImport(){
		$("importArea").style.display = "block"
		$("importText").value = ""
	}
	function cancelImport(){
		$("importArea").style.display = "none"
	}
	function doImport(){
		try{
			const txt = $("importText").value
			const obj = JSON.parse(txt)
			if(!obj || obj.version !== 1 || !Array.isArray(obj.items)) throw new Error("format")
			// basic validation
			for(const it of obj.items){
				if(!it || typeof it.id !== "string" || (it.type !== "income" && it.type !== "expense")) throw new Error("item")
				if(typeof it.date !== "string" || it.date.length !== 10) throw new Error("date")
				if(typeof it.category !== "string") throw new Error("cat")
				if(typeof it.amount !== "number" || !Number.isFinite(it.amount) || it.amount <= 0) throw new Error("amount")
				if(!CATEGORIES.includes(it.category)) throw new Error("category")
			}
			saveState(obj)
			cancelImport()
			showToast("Import fet")
			renderAll()
		}catch{
			showToast("JSON no vàlid")
		}
	}

	function wipeAll(){
		if(!confirm("Segur que vols esborrar totes les dades?")) return
		saveState({ version:1, items:[] })
		showToast("Dades esborrades")
		renderAll()
	}

	function loadDemo(){
		const demoMonth = thisMonthISO()
		const [y,m] = demoMonth.split("-")
		const mk = (day, type, cat, amount, note) => ({
			id: uuid(), type, category:cat, amount, note,
			date: `${y}-${m}-${String(day).padStart(2,"0")}`,
			createdAt: new Date().toISOString(),
		})
		const items = [
			mk(2,"expense","Supermercat", 34.60, "Compra"),
			mk(5,"expense","Transport", 10.00, "Metro"),
			mk(7,"expense","Oci", 18.90, "Cinema"),
			mk(10,"income","Transport", 5.00, "Reemborsament"),
			mk(12,"expense","Roba i complements", 29.99, "Samareta"),
			mk(15,"expense","Cosmetica i estètica", 12.50, "Crema"),
			mk(20,"income","Supermercat", 2.00, "Cupó"),
		]
		saveState({ version:1, items })
		showToast("Demo carregada")
		renderAll()
	}

	function setView(name){
		for(const v of ["Add","History","Stats"]){
			$("view"+v).classList.toggle("active", v===name)
			$("tab"+v).setAttribute("aria-current", v===name ? "page" : "false")
		}
	}

	function updateStoragePill(){
		let ok = true
		try{
			localStorage.setItem("__t", "1")
			localStorage.removeItem("__t")
		}catch{ ok = false }
		$("storagePill").textContent = ok ? "Local" : "Sense storage"
		$("storagePill").style.borderColor = ok ? "var(--border)" : "rgba(255,107,107,.6)"
	}

	// Init
	setCategoryOptions($("category"))
	setCategoryOptions($("historyCategory"), true)
	$("date").value = todayISO()
	$("monthPicker").value = thisMonthISO()
	$("statsMonth").value = thisMonthISO()

	updateStoragePill()
	renderAll()

	// Events
	$("btnQuickAddToday").addEventListener("click", () => { $("date").value = todayISO(); showToast("Data: avui") })
	$("btnAdd").addEventListener("click", addItem)
	$("amount").addEventListener("keydown", (e)=>{ if(e.key==="Enter") addItem() })

	$("btnThisMonth").addEventListener("click", ()=>{ $("monthPicker").value = thisMonthISO(); renderAll() })
	$("monthPicker").addEventListener("change", ()=>renderAll())

	$("historyMonth").addEventListener("change", ()=>renderAll())
	$("historyType").addEventListener("change", ()=>renderAll())
	$("historyCategory").addEventListener("change", ()=>renderAll())
	$("btnClearFilters").addEventListener("click", ()=>{ $("historyMonth").value=""; $("historyType").value="all"; $("historyCategory").value="all"; renderAll() })

	$("tbodyHistory").addEventListener("click", (e)=>{
		const btn = e.target.closest("button[data-del]")
		if(!btn) return
		deleteItem(btn.getAttribute("data-del"))
	})

	$("btnExport").addEventListener("click", exportJSON)
	$("btnImport").addEventListener("click", beginImport)
	$("btnCancelImport").addEventListener("click", cancelImport)
	$("btnDoImport").addEventListener("click", doImport)

	$("btnWipe").addEventListener("click", wipeAll)
	$("btnDemo").addEventListener("click", loadDemo)
	$("btnStatsThisMonth").addEventListener("click", ()=>{ $("statsMonth").value = thisMonthISO(); renderAll() })
	$("statsMonth").addEventListener("change", ()=>renderAll())

	$("tbodyMonths").addEventListener("click", (e)=>{
		const btn = e.target.closest("button[data-pick-month]")
		if(!btn) return
		const m = btn.getAttribute("data-pick-month")
		$("statsMonth").value = m
		showToast("Mes seleccionat: " + m)
		renderAll()
	})

	$("tabAdd").addEventListener("click", ()=>setView("Add"))
	$("tabHistory").addEventListener("click", ()=>setView("History"))
	$("tabStats").addEventListener("click", ()=>setView("Stats"))
})()