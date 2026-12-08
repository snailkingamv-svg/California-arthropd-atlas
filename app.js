const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "caa-observations-v1";
let selectedPhoto = null;
let selectedReference = null;
let species = [];

async function loadSpecies() {
  try {
    const response = await fetch("./data/species.json");
    species = await response.json();
  } catch (error) {
    species = [];
  }
  renderSpecies();
}
function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove("show"), 2600);
}
function getFinds() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function setFinds(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  renderFinds();
}
function switchView(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${name}`));
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === name));
  window.scrollTo({top: 0, behavior: "smooth"});
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));

function renderSpecies() {
  const query = ($("guide-search")?.value || "").trim().toLowerCase();
  const selected = $("group-filter")?.value || "All";
  const majorGroup = item => item.taxonomic_class === "Insecta" ? "Insects" : item.taxonomic_class === "Arachnida" ? "Arachnids" : item.taxonomic_class === "Chilopoda" ? "Centipedes" : item.taxonomic_class === "Diplopoda" ? "Millipedes" : "Other arthropods";
  const filtered = species.filter(item => {
    const haystack = [item.common_name,item.scientific_name,item.family,item.order,item.group,item.taxonomic_class].join(" ").toLowerCase();
    return haystack.includes(query) && (selected === "All" || majorGroup(item) === selected);
  });
  const groups = ["Insects","Arachnids","Centipedes","Millipedes","Other arthropods"];
  const root = $("taxonomy-tree");
  root.innerHTML = groups.map(groupName => {
    const members = filtered.filter(item => majorGroup(item) === groupName);
    const allCount = species.filter(item => majorGroup(item) === groupName).length;
    if (!members.length) return "";
    const orders = [...new Set(members.map(x => x.order || "Order not assigned"))].sort();
    const orderHTML = orders.map(order => {
      const orderMembers = members.filter(x => (x.order || "Order not assigned") === order);
      const families = [...new Set(orderMembers.map(x => x.family || "Family not assigned"))].sort();
      const familyHTML = families.map(family => {
        const familyMembers = orderMembers.filter(x => (x.family || "Family not assigned") === family);
        return `<details class="tax-family"><summary><span><b>${escapeHTML(family)}</b><small>${familyMembers.length} record${familyMembers.length===1?"":"s"}</small></span></summary><div class="tax-species">${familyMembers.map(item => `<article class="tax-species-card"><div><b>${escapeHTML(item.common_name)}</b><i>${escapeHTML(item.scientific_name)}</i><small>${escapeHTML(item.record_level || "Taxonomic record")} · ${escapeHTML(item.california_status || "California status needs verification")}</small></div><button class="button button-outline-card" data-species="${escapeHTML(item.id)}">View profile</button></article>`).join("")}</div></details>`;
      }).join("");
      return `<details class="tax-order"><summary><span><b>${escapeHTML(order)}</b><small>${orderMembers.length} record${orderMembers.length===1?"":"s"}</small></span></summary>${familyHTML}</details>`;
    }).join("");
    return `<details class="tax-group" open><summary><span><b>${escapeHTML(groupName)}</b><small>${members.length} of ${allCount} starter records</small></span></summary><div class="tax-orders">${orderHTML}</div></details>`;
  }).join("") || `<p class="muted">No matching groups or families. Try a broader search.</p>`;
  root.querySelectorAll("[data-species]").forEach(btn => btn.addEventListener("click", () => {
    const item = species.find(x => x.id === btn.dataset.species);
    if (item) showSpecies(item);
  }));
}
// Live California taxonomic browser: Insecta/Arachnida -> orders -> families -> species.
// GBIF occurrence facets provide California-recorded taxa; each species key is resolved to its accepted name.
const GBIF_API = "https://api.gbif.org/v1";
const TAXON_FACET_LIMIT = 1000;
async function gbifFacet(params) {
  const q = new URLSearchParams({country:"US", stateProvince:"California", limit:"0", facetLimit:String(TAXON_FACET_LIMIT), ...params});
  const r = await fetch(`${GBIF_API}/occurrence/search?${q}`);
  if (!r.ok) throw new Error(`GBIF request failed (${r.status})`);
  const d = await r.json();
  // GBIF's current occurrence API returns facets as `facets`, not `facetResults`.
  // Keep the older property as a fallback for compatibility.
  const facetList = d.facets || d.facetResults || [];
  const wanted = params.facet;
  const facet = Array.isArray(facetList)
    ? (facetList.find(item => item.field === wanted) || facetList[0])
    : facetList[wanted];
  return facet?.counts || [];
}
async function gbifTaxon(key) {
  const r = await fetch(`${GBIF_API}/species/${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`Could not resolve GBIF taxon ${key}`);
  return r.json();
}
function liveTaxonNode(title, count, inner, css="tax-order") {
  return `<details class="${css}"><summary><span><b>${escapeHTML(title)}</b><small>${Number(count||0).toLocaleString()} occurrence records</small></span></summary>${inner}</details>`;
}
async function loadLiveTaxonomy() {
  const key = $("taxon-class").value;
  const status = $("taxonomy-status"), root = $("live-taxonomy-tree");
  root.innerHTML = "";
  status.textContent = "Finding California orders in GBIF…";
  try {
    const orderFacets = await gbifFacet({classKey:key, facet:"orderKey"});
    if (!orderFacets.length) { status.textContent = "GBIF returned no order groups for this selection. Check the connection or try the other group."; return; }
    const orders=[];
    for (let i=0;i<orderFacets.length;i+=8) orders.push(...await Promise.all(orderFacets.slice(i,i+8).map(async o=>{try{return {...o,taxon:await gbifTaxon(o.name)}}catch{return {...o,taxon:{scientificName:`Order taxon ${o.name}`}}}})));
    status.textContent = `Found ${orders.length} orders with California occurrence records. Open an order to load its families.`;
    root.innerHTML = orders.map(o => `<details class="tax-group"><summary><span><b>${escapeHTML(o.taxon.scientificName || o.taxon.canonicalName || o.name)}</b><small>${Number(o.count).toLocaleString()} occurrence records</small></span></summary><div class="tax-orders"><button class="button button-outline-card load-families" data-key="${escapeHTML(o.name)}" data-count="${o.count}">Load families</button><div class="family-slot"></div></div></details>`).join("");
    root.querySelectorAll(".load-families").forEach(btn => btn.addEventListener("click", async () => {
      const slot = btn.nextElementSibling;
      if (btn.dataset.loaded === "yes") { slot.classList.toggle("hidden"); return; }
      btn.disabled = true; btn.textContent = "Loading families…";
      try {
        const familyFacets = await gbifFacet({classKey:key, orderKey:btn.dataset.key, facet:"familyKey"});
        const fams=[];
        for(let i=0;i<familyFacets.length;i+=8) fams.push(...await Promise.all(familyFacets.slice(i,i+8).map(async f=>{try{return {...f,taxon:await gbifTaxon(f.name)}}catch{return {...f,taxon:{scientificName:`Family taxon ${f.name}`}}}})));
        slot.innerHTML = fams.length ? fams.map(f => `<details class="tax-family"><summary><span><b>${escapeHTML(f.taxon.scientificName || f.taxon.canonicalName || f.name)}</b><small>${Number(f.count).toLocaleString()} occurrence records</small></span></summary><div class="tax-species"><button class="button button-outline-card load-species" data-key="${escapeHTML(f.name)}">Load all listed species</button><div class="species-slot"></div></div></details>`).join("") : `<p class="muted small">No family facets for this order.</p>`;
        slot.querySelectorAll(".load-species").forEach(fbtn => fbtn.addEventListener("click", async () => {
          const speciesSlot = fbtn.nextElementSibling;
          if (fbtn.dataset.loaded === "yes") { speciesSlot.classList.toggle("hidden"); return; }
          fbtn.disabled = true; fbtn.textContent = "Loading species names…";
          try {
            const sp = await gbifFacet({classKey:key, orderKey:btn.dataset.key, familyKey:fbtn.dataset.key, facet:"speciesKey"});
            if (!sp.length) { speciesSlot.innerHTML = `<p class="muted small">No species-level keys returned. Some records may only be identified to genus or family.</p>`; }
            else {
              speciesSlot.innerHTML = `<p class="muted small">Resolving ${sp.length} GBIF species names…</p>`;
              const resolved=[];
              for (let i=0;i<sp.length;i+=8) {
                const batch=await Promise.all(sp.slice(i,i+8).map(async item=>{try{return await gbifTaxon(item.name)}catch{return {key:item.name, scientificName:`GBIF taxon ${item.name}`, rank:"UNKNOWN"}}}));
                resolved.push(...batch);
              }
              speciesSlot.innerHTML = resolved.map(t => `<article class="tax-species-card"><div><b><i>${escapeHTML(t.scientificName || t.canonicalName || "Unresolved name")}</i></b><small>${escapeHTML(t.rank || "Taxon")} · GBIF taxon ${escapeHTML(t.key)}</small></div><a class="button button-outline-card" href="https://www.gbif.org/species/${encodeURIComponent(t.key)}" target="_blank" rel="noreferrer">Taxon profile ↗</a></article>`).join("");
            }
            fbtn.dataset.loaded="yes"; fbtn.textContent=`Show / hide species (${sp.length})`; fbtn.disabled=false;
          } catch(e) { speciesSlot.innerHTML=`<p class="muted small">Could not load species: ${escapeHTML(e.message)}</p>`; fbtn.textContent="Retry species"; fbtn.disabled=false; }
        }));
        btn.dataset.loaded="yes"; btn.textContent=`Show / hide families (${fams.length})`; btn.disabled=false;
      } catch(e) { slot.innerHTML=`<p class="muted small">Could not load families: ${escapeHTML(e.message)}</p>`; btn.textContent="Retry families"; btn.disabled=false; }
    }));
  } catch(e) { status.textContent=`Could not load taxonomy: ${e.message}. Check your connection and try again.`; }
}
$("load-taxonomy").addEventListener("click", loadLiveTaxonomy);

// Live California arthropod checklist built from GBIF occurrence-name facets.
let checklistOffset = 0;
let checklistNames = [];
const CHECKLIST_PAGE_SIZE = 500;
async function loadChecklist(reset = false) {
  const status = $("checklist-status"), target = $("checklist-results"), more = $("checklist-more");
  if (reset) { checklistOffset = 0; checklistNames = []; target.innerHTML = ""; }
  status.textContent = "Loading California arthropod occurrence names from GBIF…";
  more.classList.add("hidden");
  try {
    const params = new URLSearchParams({country:"US", stateProvince:"California", taxonKey:"54", facet:"scientificName", facetLimit:String(CHECKLIST_PAGE_SIZE), facetOffset:String(checklistOffset), limit:"0"});
    const response = await fetch(`https://api.gbif.org/v1/occurrence/search?${params}`);
    if (!response.ok) throw new Error(`GBIF returned HTTP ${response.status}`);
    const data = await response.json();
    const facet = (data.facetResults || []).find(x => x.field === "SCIENTIFIC_NAME" || x.field === "scientificName") || (data.facetResults || [])[0];
    const counts = facet?.counts || [];
    if (!counts.length && checklistOffset === 0) { status.textContent = "GBIF returned no name facets for this query. Try again later or use Explore records."; return; }
    checklistNames.push(...counts); checklistOffset += counts.length; renderChecklist();
    status.textContent = `Loaded ${checklistNames.length.toLocaleString()} distinct scientific-name entries from GBIF facets. GBIF reports ${Number(data.count || 0).toLocaleString()} matching occurrence records. These are occurrence names, not a verified species total.`;
    if (counts.length === CHECKLIST_PAGE_SIZE) more.classList.remove("hidden");
  } catch (error) { status.textContent = `Could not load GBIF checklist: ${error.message}. Check your internet connection and try again.`; }
}
function renderChecklist() {
  const query = ($("checklist-search").value || "").trim().toLowerCase();
  const filtered = checklistNames.filter(x => String(x.name || "").toLowerCase().includes(query));
  $("checklist-results").innerHTML = filtered.map(item => `<article class="result-card"><h4><i>${escapeHTML(item.name)}</i></h4><p>${Number(item.count || 0).toLocaleString()} matching occurrence records</p><a href="https://www.gbif.org/occurrence/search?country=US&state_province=California&taxon_key=54&scientific_name=${encodeURIComponent(item.name)}" target="_blank" rel="noreferrer">Open California records for this name ↗</a></article>`).join("") || `<p class="muted">No loaded names match that filter.</p>`;
}
$("load-checklist").addEventListener("click", () => loadChecklist(true));
$("checklist-more").addEventListener("click", () => loadChecklist(false));
$("checklist-search").addEventListener("input", renderChecklist);

function showSpecies(item) {
  const detail = [
    `${item.common_name} (${item.scientific_name})`,
    `Major group: ${item.taxonomic_class || item.group}`,
    `Order: ${item.order || "Not specified"}`,
    `Family: ${item.family || "Not specified"}`,
    `Record level: ${item.record_level || "Not specified"}`,
    `California status: ${item.california_status || "Needs verification"}`,
    `Identification notes: ${item.identification || "No diagnostic notes yet."}`,
    `Habitat: ${item.habitat || "Not specified"}`,
    `Sources: ${(item.sources || []).join(", ") || "Not yet attached"}`
  ].join("\n");
  alert(detail);
}
$("guide-search").addEventListener("input", renderSpecies);
$("group-filter").addEventListener("change", renderSpecies);

$("photo-input").addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) return toast("Please choose an image file.");
  selectedPhoto = file;
  const preview = $("photo-preview");
  preview.src = URL.createObjectURL(file);
  preview.classList.remove("hidden");
  $("save-observation").disabled = false;
  toast("Photo added. Add notes and search references.");
});

async function searchINaturalist(query, target) {
  if (!query) return toast("Enter a common or scientific name first.");
  target.innerHTML = `<p class="muted">Searching iNaturalist taxonomy…</p>`;
  try {
    const url = `https://api.inaturalist.org/v1/taxa/autocomplete?q=${encodeURIComponent(query)}&per_page=8`;
    const response = await fetch(url, {headers: {"Accept": "application/json"}});
    if (!response.ok) throw new Error(`iNaturalist returned ${response.status}`);
    const data = await response.json();
    const taxa = data.results || [];
    if (!taxa.length) {
      target.innerHTML = `<p class="muted">No matching taxa found. Try another spelling or a broader group.</p>`;
      return;
    }
    target.innerHTML = taxa.map(t => `
      <article class="result-card">
        <h4>${escapeHTML(t.preferred_common_name || t.name)}</h4>
        <p><i>${escapeHTML(t.name)}</i> · ${escapeHTML(t.rank || "taxon")}${t.iconic_taxon_name ? " · " + escapeHTML(t.iconic_taxon_name) : ""}</p>
        <a href="https://www.inaturalist.org/taxa/${encodeURIComponent(t.id)}" target="_blank" rel="noreferrer">Open iNaturalist taxon ↗</a>
        <a href="https://www.inaturalist.org/observations?taxon_id=${encodeURIComponent(t.id)}&place_id=14" target="_blank" rel="noreferrer">Browse California observations ↗</a>
        <button class="button button-dark choose-reference" data-id="${t.id}" data-name="${escapeHTML(t.name)}" data-common="${escapeHTML(t.preferred_common_name || "")}">Use as candidate</button>
      </article>`).join("");
    target.querySelectorAll(".choose-reference").forEach(btn => btn.addEventListener("click", () => {
      selectedReference = {id: btn.dataset.id, scientific_name: btn.dataset.name, common_name: btn.dataset.common};
      $("save-observation").disabled = !selectedPhoto;
      toast(`Candidate selected: ${selectedReference.scientific_name}`);
    }));
  } catch (error) {
    target.innerHTML = `<p class="muted">Could not reach iNaturalist. Check your connection and try again. (${escapeHTML(error.message)})</p>`;
  }
}
$("photo-search-btn").addEventListener("click", () => searchINaturalist($("photo-search").value.trim(), $("photo-results")));
$("photo-search").addEventListener("keydown", e => { if (e.key === "Enter") $("photo-search-btn").click(); });
$("record-search-btn").addEventListener("click", () => searchRecords($("record-search").value.trim()));
$("record-search").addEventListener("keydown", e => { if (e.key === "Enter") $("record-search-btn").click(); });

async function searchRecords(query) {
  const target = $("record-results");
  if (!query) return toast("Enter a taxon name.");
  target.innerHTML = `<p class="muted">Searching reference sources…</p>`;
  const sections = [];
  try {
    const iurl = `https://api.inaturalist.org/v1/taxa/autocomplete?q=${encodeURIComponent(query)}&per_page=5`;
    const ir = await fetch(iurl);
    const idata = await ir.json();
    const taxa = idata.results || [];
    sections.push(`<h3>iNaturalist taxa</h3>` + (taxa.length ? taxa.map(t => `
      <article class="result-card"><h4>${escapeHTML(t.preferred_common_name || t.name)}</h4>
      <p><i>${escapeHTML(t.name)}</i> · ${escapeHTML(t.rank || "taxon")}</p>
      <a href="https://www.inaturalist.org/observations?taxon_id=${t.id}&place_id=14" target="_blank" rel="noreferrer">California observations ↗</a></article>`).join("") : `<p class="muted">No taxon matches.</p>`));
  } catch { sections.push(`<p class="muted">iNaturalist lookup unavailable.</p>`); }
  try {
    const gurl = `https://api.gbif.org/v1/occurrence/search?country=US&stateProvince=California&scientificName=${encodeURIComponent(query)}&limit=5`;
    const gr = await fetch(gurl);
    const gd = await gr.json();
    const records = gd.results || [];
    sections.push(`<h3>GBIF California occurrence records</h3>` + (records.length ? records.map(r => `
      <article class="result-card"><h4>${escapeHTML(r.scientificName || query)}</h4>
      <p>${escapeHTML(r.basisOfRecord || "Occurrence")} · ${escapeHTML(r.institutionCode || "Institution not listed")} · ${escapeHTML(r.year || "Date unknown")}</p>
      <p>${escapeHTML(r.locality || r.stateProvince || "Locality not provided")}</p>
      ${r.key ? `<a href="https://www.gbif.org/occurrence/${r.key}" target="_blank" rel="noreferrer">Open GBIF record ↗</a>` : ""}</article>`).join("") : `<p class="muted">No matching California GBIF records returned. Try a scientific name or broader taxon.</p>`));
  } catch { sections.push(`<p class="muted">GBIF lookup unavailable.</p>`); }
  sections.push(`<p class="muted small">CalBug records may also be represented in aggregated collection datasets, including GBIF where published. This starter does not yet query a dedicated CalBug endpoint or claim that all CalBug holdings are indexed here.</p>`);
  target.innerHTML = sections.join("");
}

$("save-observation").addEventListener("click", async () => {
  if (!selectedPhoto) return;
  const record = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    created_at: new Date().toISOString(),
    notes: $("observation-notes").value.trim(),
    place: $("observation-place").value.trim(),
    candidate: selectedReference,
    photo_name: selectedPhoto.name,
    photo_data: await fileToDataURL(selectedPhoto),
    identification_status: selectedReference ? "Candidate selected — unverified" : "Unidentified"
  };
  const finds = getFinds();
  finds.unshift(record);
  setFinds(finds);
  toast("Observation saved on this device.");
  $("save-observation").disabled = true;
});
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function renderFinds() {
  const finds = getFinds();
  $("find-count").textContent = finds.length;
  $("find-list").innerHTML = finds.length ? finds.map(f => `
    <article class="find-card">
      ${f.photo_data ? `<img src="${f.photo_data}" alt="">` : ""}
      <div><strong>${escapeHTML(f.candidate?.common_name || f.candidate?.scientific_name || "Unidentified arthropod")}</strong>
      <small>${escapeHTML(f.identification_status)} · ${new Date(f.created_at).toLocaleDateString()}</small>
      <small>${escapeHTML(f.place || "Location not added")}</small>
      <small>${escapeHTML(f.notes || "No field notes")}</small></div>
      <button class="button button-outline-card delete-find" data-id="${escapeHTML(f.id)}">Delete</button>
    </article>`).join("") : `<p class="muted">No observations saved yet. Add a photograph to start your notebook.</p>`;
  document.querySelectorAll(".delete-find").forEach(btn => btn.addEventListener("click", () => setFinds(getFinds().filter(f => f.id !== btn.dataset.id))));
}
$("export-finds").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(getFinds(), null, 2)], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "california-arthropod-atlas-observations.json"; a.click();
  URL.revokeObjectURL(url);
});
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function updateConnection() {
  const node = $("connection");
  node.textContent = navigator.onLine ? "Online · sync-ready" : "Offline · local mode";
  node.style.color = navigator.onLine ? "#2f7048" : "#8b6222";
}
window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
updateConnection();
loadSpecies();
renderFinds();