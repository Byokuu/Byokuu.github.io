const $ = id => document.getElementById(id);
const fmtT = ms => new Date(ms).toLocaleString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const labelOf = o => o.title || o.name || o.area || o.itemName || "";

const isSupplyPage = () => (document.body.dataset.page || document.body.dataset.role || "").toLowerCase() === "famo";
const currentOfficeScope = () => {
    const p = (document.body.dataset.page || document.body.dataset.role || "").toLowerCase();
    return (p === "famo" || p === "admin_office") ? p : "";
};
const currentPortalSource = () => {
    const p = (document.body.dataset.page || document.body.dataset.role || "").toLowerCase();
    if (p === "admin_office") return "admin_office";
    if (p === "famo" || p === "admin") return "famo";
    return "client";
};
const isClientTicket = t => (t.source || "client") === "client";
const isOfficeTicket = t => t.source === "admin_office";

const ROOM_ASSET_COLUMNS = [
    { key: "article", label: "Article / Item", nowrap: true },
    { key: "description", label: "Description", nowrap: false },
    { key: "oldPropNo", label: "Old Property No.", nowrap: true },
    { key: "newPropNo", label: "New Property No. Assigned", nowrap: true },
    { key: "unit", label: "Unit of Measurement", nowrap: true },
    { key: "qty", label: "Qty per Physical Count", nowrap: true },
    { key: "condition", label: "Condition", nowrap: true },
    { key: "serialNo", label: "Serial Number", nowrap: true },
    { key: "remarks", label: "Remarks", nowrap: false },
    { key: "location", label: "Location", nowrap: true },
    { key: "assetType", label: "Type of Asset", nowrap: true }
];

const nextPrefixedId = (list, prefix, pad) => {
    const maxNum = list.reduce((max, item) => {
        const parts = String(item?.id || "").split("-");
        const num = parseInt(parts[parts.length - 1], 10);
        return Number.isFinite(num) && num > max ? num : max;
    }, 0);
    return `${prefix}-${String(maxNum + 1).padStart(pad, "0")}`;
};

const roomLabelOf = a => {
    if (!a || typeof a !== "object") return "Unassigned Room";
    const bld = String(a.building || "").trim();
    const rm = String(a.room || a.location || "").trim();
    if (bld && rm) return `${bld} - ${rm}`;
    return rm || bld || "Unassigned Room";
};

const recordLabelOf = o => {
    if (!o || typeof o !== "object") return "Record";
    return String(
        o.article ||
        o.name ||
        o.title ||
        roomLabelOf(o) ||
        o.id ||
        "Record"
    ).trim();
};

const coll = (key, prefix, pad, kind, opts = {}) => {
    const scoped = !!opts.scoped;
    const sharedAll = !!opts.sharedAll;
    const rawAll = () => {
        try {
            const parsed = JSON.parse(localStorage.getItem(key));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };
    const saveRaw = l => localStorage.setItem(key, JSON.stringify(l));

    return {
        rawAll,
        all() {
            const list = rawAll();
            if (sharedAll) return list;
            const scope = scoped ? currentOfficeScope() : "";
            if (!scope) return list;
            return list.filter(x => (x.scope || x.office || "") === scope);
        },
        save(l) {
            if (sharedAll) {
                saveRaw(l);
                return;
            }
            const scope = scoped ? currentOfficeScope() : "";
            if (!scope) {
                saveRaw(l);
                return;
            }
            const others = rawAll().filter(x => (x.scope || x.office || "") !== scope);
            saveRaw([...l, ...others]);
        },
        note(o, text) {
            if (!o) return;
            const by = sessionStorage.getItem("fixit_admin_name");
            const entryText = by ? `${text} (by ${by})` : text;
            o.events = (o.events || []).concat({ ts: Date.now(), text: entryText });
            if (kind) {
                Log.add({
                    kind,
                    ref: o.id,
                    text: `${o.id} (${recordLabelOf(o)}) - ${entryText}`
                }, o.scope || currentOfficeScope());
            }
        },
        add(o, text) {
            const scope = scoped ? currentOfficeScope() : "";
            if (scope && !o.scope) o.scope = scope;
            if (!o.source) o.source = currentPortalSource();
            const l = this.all();
            o.id = nextPrefixedId(rawAll(), prefix, pad);
            o.createdAt = o.updatedAt = Date.now();
            o.events = [];
            if (text) this.note(o, text);
            l.unshift(o);
            this.save(l);
            return o;
        },
        patch(id, p, text) {
            const l = this.all(), o = l.find(x => x.id === id);
            if (o) {
                Object.assign(o, p, { updatedAt: Date.now() });
                if (text) this.note(o, text);
                this.save(l);
            }
            return o;
        },
        remove(id, text) {
            const l = this.all();
            const o = l.find(x => x.id === id);
            if (o && text) this.note(o, text);
            this.save(l.filter(x => x.id !== id));
        }
    };
};

const Tickets = coll("fixit_tickets", "FX", 4, "ticket", { sharedAll: true }),
    Assets = coll("fixit_assets", "AS", 3, "asset", { scoped: true }),
    Supplies = coll("fixit_supplies", "SP", 3, "supply", { scoped: true }),
    Cleanings = coll("fixit_cleanings", "CL", 4, "cleaning"),
    Loans = coll("fixit_loans", "LN", 4, "loan"),
    Log = {
        ...coll("fixit_log", "LG", 5, null, { scoped: true }),
        add(entry, scopeOverride) {
            const list = this.all();
            const rec = {
                ...entry,
                id: nextPrefixedId(this.rawAll(), "LG", 5),
                createdAt: Date.now(),
                scope: scopeOverride || currentOfficeScope() || ""
            };
            list.unshift(rec);
            this.save(list);
            return rec;
        }
    };

const invStore = () => (isSupplyPage() ? Supplies : Assets);
const invItemOf = id => invStore().all().find(a => a.id === id);
const isAdminOffice = () => (document.body.dataset.page || document.body.dataset.role || "").toLowerCase() === "admin_office";
const RoomAssets = coll("fixit_room_assets", "RM", 3, "room_asset", { sharedAll: true });
const roomStore = () => (isAdminOffice() ? RoomAssets : { all: () => [], add: () => null, patch: () => null, remove: () => { } });
const roomItemOf = id => roomStore().all().find(a => a.id === id);

function normalizeRoomCode(room = "", building = "") {
    let rawRoom = String(room).trim().toUpperCase();
    const rawBuilding = String(building).trim().toUpperCase();

    if (!rawRoom) return "";

    if (rawBuilding && rawRoom.includes(" - ")) {
        const parts = rawRoom.split(" - ").map(s => s.trim());
        if (parts[0] === rawBuilding && parts.length > 1) {
            rawRoom = parts.slice(1).join(" ");
        }
    }

    const words = rawBuilding.replace(/[^A-Z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
    const initials = words.map((w) => w[0]).join("");

    let cleaned = rawRoom.replace(/[\s\-_]+/g, "");

    if (initials.length >= 2 && cleaned.startsWith(initials) && cleaned.length > initials.length) {
        cleaned = cleaned.slice(initials.length);
    }

    if (/^\d+$/.test(cleaned)) {
        cleaned = String(Number(cleaned));
    }

    return cleaned;
}

function buildRoomLookupKey(building = "", room = "") {
    const bKey = String(building).trim().toLowerCase().replace(/\s+/g, " ");
    const rKey = normalizeRoomCode(room, building).toLowerCase();
    return `${bKey}::${rKey}`;
}

function parseReportQuantity(text = "", explicitQty = null) {
    if (explicitQty !== null && explicitQty !== undefined && explicitQty !== "") {
        const num = Number(explicitQty);
        if (Number.isFinite(num) && num > 0) return Math.floor(num);
    }

    const str = String(text).trim();
    if (!str) return 1;

    const leadingMatch = str.match(/^\s*(\d+)\s*(?:x\b|\s+broken\b|\s+[a-zA-Z]+)/i);
    if (leadingMatch) {
        const val = parseInt(leadingMatch[1], 10);
        if (val > 0) return val;
    }

    const brokenMatch = str.match(/\b(\d+)\s+broken\b|\bbroken\s+(\d+)\b/i);
    if (brokenMatch) {
        const val = parseInt(brokenMatch[1] || brokenMatch[2], 10);
        if (val > 0) return val;
    }

    return 1;
}

function getRoomAssetName(asset) {
    if (!asset || typeof asset !== "object") return "";
    return String(
        asset.article ||
        asset.name ||
        asset.assetName ||
        asset.description ||
        ""
    ).trim();
}

function normalizeRoomAsset(asset = {}) {
    const article = getRoomAssetName(asset);
    const broken = Math.max(0, Number(asset.broken) || 0);
    const rawAvailable = asset.available !== undefined
        ? Number(asset.available)
        : (asset.qty !== undefined
            ? Number(asset.qty)
            : Number(asset.working ?? asset.total ?? 0));
    const available = Math.max(0, Number.isFinite(rawAvailable) ? rawAvailable : 0);
    const total = asset.total !== undefined
        ? Math.max(available + broken, Number(asset.total) || 0)
        : available + broken;
    const unit = String(asset.unit || "pcs").trim() || "pcs";
    const condition = String(
        asset.condition || (broken > 0 && available === 0 ? "Unserviceable" : "Serviceable")
    ).trim();

    return {
        ...asset,
        article,
        name: article,
        description: String(asset.description || "").trim(),
        assetType: String(asset.assetType || asset.category || "Other").trim() || "Other",
        oldPropNo: String(asset.oldPropNo || "").trim(),
        newPropNo: String(asset.newPropNo || "").trim(),
        serialNo: String(asset.serialNo || "").trim(),
        unit,
        qty: available,
        broken,
        available,
        working: available,
        total,
        condition,
        location: String(asset.location || roomLabelOf(asset) || "").trim(),
        remarks: String(asset.remarks || "").trim()
    };
}

const RESOLVED_STATUSES = new Set(["fixed", "cancelled", "canceled"]);

function isResolvedStatus(status = "") {
    return RESOLVED_STATUSES.has(String(status).trim().toLowerCase());
}

function extractAssetNameFromTicket(ticket) {
    const explicit = String(
        ticket.affectedAssetName || ticket.assetName || ticket.article || ticket.asset || ""
    ).trim().toLowerCase();
    if (explicit) return explicit;

    const title = String(ticket.title || "").trim().toLowerCase();
    if (!title) return "";

    return title
        .replace(/^\s*\d+\s*x?\s*/i, "")
        .replace(/^(broken|damaged|cracked|leaking|missing|unserviceable)\s+/i, "")
        .trim();
}

function findMatchingRoomAsset(assets, ticket) {
    if (ticket.affectedAssetId) {
        const byId = assets.find((a) => String(a.id) === String(ticket.affectedAssetId));
        if (byId) return byId;
    }

    const targetRoomKey = buildRoomLookupKey(
        ticket.affectedBuilding || ticket.building || "",
        ticket.affectedRoom || ticket.room || ticket.location || ""
    );
    const targetName = extractAssetNameFromTicket(ticket);
    const targetPropNo = String(
        ticket.newPropNo || ticket.oldPropNo || ticket.propertyNo || ""
    ).trim().toLowerCase();

    return assets.find((a) => {
        if (a.archived) return false;
        const aRoomKey = buildRoomLookupKey(a.building || "", a.room || a.location || "");
        if (targetRoomKey && aRoomKey && aRoomKey !== targetRoomKey) return false;

        if (targetPropNo) {
            const aNewProp = String(a.newPropNo || "").trim().toLowerCase();
            const aOldProp = String(a.oldPropNo || "").trim().toLowerCase();
            if (aNewProp === targetPropNo || aOldProp === targetPropNo) return true;
        }

        const aName = getRoomAssetName(a).toLowerCase();
        if (!targetName) return true;
        return aName === targetName || aName.includes(targetName) || targetName.includes(aName);
    });
}

function applyTicketDeduction(assets, ticket, qtyToDeduct) {
    const asset = findMatchingRoomAsset(assets, ticket);
    if (!asset) return { deducted: 0, asset: null };

    const norm = normalizeRoomAsset(asset);
    const qty = Math.max(1, Number(qtyToDeduct) || 1);
    const actualDeduct = Math.min(qty, norm.available);

    norm.available = Math.max(0, norm.available - actualDeduct);
    norm.working = norm.available;
    norm.qty = norm.available;
    norm.broken = norm.broken + actualDeduct;
    if (norm.available === 0 && norm.broken > 0) {
        norm.condition = "Unserviceable";
    }

    Object.assign(asset, norm);
    ticket.affectedAssetId = asset.id;
    ticket.deductedQty = (Number(ticket.deductedQty) || 0) + actualDeduct;

    return { deducted: actualDeduct, asset };
}

function restoreTicketDeduction(assets, ticket) {
    const pendingRestore = Number(ticket.deductedQty) || 0;
    const asset = findMatchingRoomAsset(assets, ticket);

    if (!asset) {
        ticket.deductedQty = 0;
        return { restored: 0, asset: null };
    }

    const norm = normalizeRoomAsset(asset);
    const qtyToRestore = pendingRestore > 0
        ? pendingRestore
        : parseReportQuantity(`${ticket.title || ""} ${ticket.description || ""}`, ticket.qty);
    const restoreAmount = Math.min(qtyToRestore, norm.broken);

    if (restoreAmount <= 0) {
        ticket.deductedQty = 0;
        return { restored: 0, asset };
    }

    norm.broken = Math.max(0, norm.broken - restoreAmount);
    norm.available = norm.available + restoreAmount;
    norm.working = norm.available;
    norm.qty = norm.available;
    if (norm.available > 0) {
        norm.condition = "Serviceable";
    }

    Object.assign(asset, norm);
    ticket.deductedQty = 0;

    return { restored: restoreAmount, asset };
}

function handleTicketLifecycle(assets, ticket, { isNew = false, previousStatus = "", nextStatus = "" } = {}) {
    const currentStatus = nextStatus || ticket.status || "Open";
    const textContext = `${ticket.title || ""} ${ticket.description || ticket.details || ticket.issue || ""}`.trim();

    if (isNew) {
        if (!isResolvedStatus(currentStatus) && (Number(ticket.deductedQty) || 0) === 0) {
            const qty = parseReportQuantity(textContext, ticket.qty);
            applyTicketDeduction(assets, ticket, qty);
        }
        return ticket;
    }

    const wasResolved = isResolvedStatus(previousStatus);
    const nowResolved = isResolvedStatus(currentStatus);

    if (!wasResolved && nowResolved) {
        restoreTicketDeduction(assets, ticket);
    } else if (wasResolved && !nowResolved && (Number(ticket.deductedQty) || 0) === 0) {
        const qty = parseReportQuantity(textContext, ticket.qty);
        applyTicketDeduction(assets, ticket, qty);
    }

    return ticket;
}

function syncBrokenColumnVisibility(tableEl) {
    if (!tableEl) return;

    const rows = Array.from(tableEl.querySelectorAll("tbody tr"));
    const visibleRows = rows.filter((tr) => {
        if (tr.hidden || tr.style.display === "none") return false;
        const computed = window.getComputedStyle(tr);
        return computed.display !== "none" && computed.visibility !== "hidden";
    });

    const hasAnyBroken = visibleRows.some((tr) => {
        const cell = tr.querySelector(".col-broken[data-broken], td.col-broken");
        if (!cell) return false;
        const count = cell.dataset.broken !== undefined
            ? Number(cell.dataset.broken)
            : Number(cell.textContent.trim());
        return Number.isFinite(count) && count > 0;
    });

    tableEl.querySelectorAll(".col-broken").forEach((el) => {
        el.classList.toggle("is-hidden-col", !hasAnyBroken);
    });
}

Tickets.setStatus = (id, s) => {
    const msg = { Fixed: "Marked as fixed", "In progress": "Work started", Pending: "Reopened (back to pending)" }[s];
    const allTickets = Tickets.rawAll();
    const existing = allTickets.find((x) => x.id === id);
    const prevStatus = existing ? existing.status : "";
    let qtyDelta = 0;
    let affectedId = existing?.affectedAssetId || null;
    let nextDeductedQty = Number(existing?.deductedQty) || 0;

    mutateRoomAssets((raw) => {
        if (!existing) return false;
        const beforeDeducted = Number(existing.deductedQty) || 0;
        const copy = { ...existing, status: s };
        handleTicketLifecycle(raw, copy, { isNew: false, previousStatus: prevStatus, nextStatus: s });
        affectedId = copy.affectedAssetId || affectedId;
        nextDeductedQty = Number(copy.deductedQty) || 0;
        qtyDelta = nextDeductedQty - beforeDeducted;
        return qtyDelta !== 0;
    });

    Tickets.patch(id, {
        status: s,
        fixedAt: s === "Fixed" ? Date.now() : null,
        affectedAssetId: affectedId,
        deductedQty: nextDeductedQty
    }, msg);

    if (qtyDelta !== 0 && affectedId) {
        const asset = RoomAssets.rawAll().find((a) => a.id === affectedId) || null;
        if (asset) {
            const absQty = Math.abs(qtyDelta);
            const unitTxt = asset.unit || "pcs";
            const itemName = getRoomAssetName(asset) || asset.id;
            const logText = qtyDelta < 0
                ? `${asset.id} (${itemName}) - Restored ${absQty} ${unitTxt} to available stock (${id} -> ${s})`
                : `${asset.id} (${itemName}) - Re-deducted ${absQty} ${unitTxt} as broken (${id} -> ${s})`;
            Log.add({ kind: "room_asset", ref: asset.id, text: logText }, "admin_office");
        }
        window.dispatchEvent(new Event("storage"));
    }
};

/* timeline helpers */
const eventsOf = o => o.events && o.events.length ? o.events : [{ ts: o.createdAt, text: "Created" }];
const tlItems = o => eventsOf(o).map(v => `<li><div>${esc(v.text)}</div><div class="when">${fmtT(v.ts)}</div></li>`).join("");
const tlBtn = (k, id) => `<button type="button" class="tid-link" data-tl="${k}" data-id="${id}">${id}</button><div class="small text-secondary">View timeline</div>`;
const spanTxt = ms => { const h = ms / 36e5; return h < 1 ? Math.max(1, Math.round(ms / 6e4)) + " min" : h < 48 ? h.toFixed(1) + " h" : (h / 24).toFixed(1) + " days"; };
function showTimeline(c, id) {
    const o = c.all().find(x => x.id === id); if (!o) return;
    $("tlTitle").textContent = `${o.id} - ${recordLabelOf(o)}`;
    const bits = [`Added ${fmtT(o.createdAt)}`];
    if (o.fixedAt) bits.push(`Fixed ${fmtT(o.fixedAt)} (after ${spanTxt(o.fixedAt - o.createdAt)})`);
    if (o.cleanedAt) bits.push(`Cleaned ${fmtT(o.cleanedAt)}`);
    if (o.returnedAt) bits.push(`Returned ${fmtT(o.returnedAt)}`);
    const roomInfo = (o.building || o.room) ? `Room: ${roomLabelOf(o)}` : "";
    const propInfo = (o.newPropNo || o.oldPropNo) ? `Property No.: ${o.newPropNo || o.oldPropNo}` : "";
    if (roomInfo) bits.push(roomInfo);
    if (propInfo) bits.push(propInfo);
    $("tlSummary").innerHTML = bits.map(esc).join("<br>") + (o.photos && o.photos.length ? '<div class="mt-2">' + photoStrip(o) + "</div>" : "");
    $("tlBody").innerHTML = tlItems(o);
    bootstrap.Modal.getOrCreateInstance("#timelineModal").show();
}
const Store = Tickets;

/* asset helpers */
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtD = d => d ? new Date(d + "T00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "-";
const assetOf = id => Assets.all().find(a => a.id === id) || RoomAssets.all().find(a => a.id === id) || null;

function bindRole(roleId, wrapId, inputId) {
    const r = $(roleId); if (!r) return () => { };
    const sync = () => {
        const s = r.value === "Student";
        $(wrapId).classList.toggle("d-none", !s);
        const i = $(inputId); i.required = s; if (!s) i.value = "";
    };
    r.addEventListener("change", sync); sync(); return sync;
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = ms => new Date(ms).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const roleBadge = t => {
    const r = String(t.role || "").trim();
    if (!r) return `<span class="badge text-bg-light border ms-1">Client</span>`;
    const label = r === "Student" ? "Student" : r === "Professor" ? "Professor" : "Employee";
    const cls = label === "Student" ? "bg-primary-subtle text-primary-emphasis border-primary-subtle"
        : label === "Professor" ? "bg-info-subtle text-info-emphasis border-info-subtle"
            : "bg-warning-subtle text-warning-emphasis border-warning-subtle";
    return `<span class="badge border ms-1 ${cls}">${label}</span>`;
};
const who = t => t.role === "Office" ? "Office - " + (t.via || "logged") :
    (t.role || "Student") + ((t.idNo || t.studentNo) ? " - " + (t.idNo || t.studentNo) : "");
const badge = s => {
    const raw = String(s ?? "");
    const cls = esc(raw.trim().replace(/\s+/g, "-"));
    return `<span class="badge-status st-${cls}">${esc(raw)}</span>`;
};

function toast(msg) {
    const wrap = document.getElementById("toasts");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast align-items-center text-bg-dark border-0 show mb-2";
    el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(msg)}</div></div>`;
    wrap.appendChild(el); setTimeout(() => el.remove(), 3000);
}

/* ---------- Photos (kept in the browser's IndexedDB) ---------- */
const PhotoDB = {
    db: null,
    open() {
        if (this.db) return Promise.resolve(this.db);
        return new Promise((res, rej) => {
            const r = indexedDB.open("campuscare", 1);
            r.onupgradeneeded = () => {
                if (!r.result.objectStoreNames.contains("photos")) {
                    r.result.createObjectStore("photos");
                }
            };
            r.onsuccess = () => { this.db = r.result; res(r.result); };
            r.onerror = () => rej(r.error);
        });
    },
    async run(mode, fn) {
        const db = await this.open();
        return new Promise((res, rej) => {
            const tx = db.transaction("photos", mode);
            const req = fn(tx.objectStore("photos"));
            tx.oncomplete = () => res(req && req.result);
            tx.onerror = () => rej(tx.error);
        });
    },
    put(id, blob) { return this.run("readwrite", s => s.put(blob, id)); },
    get(id) { return this.run("readonly", s => s.get(id)); },
    remove(id) { return this.run("readwrite", s => s.delete(id)); }
};

const photoCache = {};

async function photoUrl(id) {
    if (!id) return "";
    if (!(id in photoCache)) {
        try {
            const b = await PhotoDB.get(id);
            photoCache[id] = b ? URL.createObjectURL(b) : "";
        } catch {
            photoCache[id] = "";
        }
    }
    return photoCache[id];
}

function revokePhotoUrl(id) {
    if (!id) return;
    if (id in photoCache && photoCache[id]) {
        URL.revokeObjectURL(photoCache[id]);
    }
    delete photoCache[id];
}

function resizeImage(file, max = 1280) {
    return new Promise((res, rej) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
            const s = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement("canvas");
            c.width = Math.round(img.width * s);
            c.height = Math.round(img.height * s);
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            c.toBlob(b => b ? res(b) : rej(new Error("resize failed")), "image/jpeg", 0.78);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            rej(new Error("not an image"));
        };
        img.src = url;
    });
}

const photoStrip = t => (t && Array.isArray(t.photos) && t.photos.length)
    ? `<div class="photo-strip">${t.photos.map(id => `<button type="button" class="photo-thumb" data-photo="${esc(id)}" aria-label="View photo"><img alt=""></button>`).join("")}</div>`
    : "";

async function hydratePhotos(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    for (const b of root.querySelectorAll(".photo-thumb:not([data-ready])")) {
        b.dataset.ready = "1";
        const url = await photoUrl(b.dataset.photo);
        const img = b.querySelector("img");
        if (url && img) {
            img.src = url;
        } else {
            b.classList.add("d-none");
        }
    }
}

const Photos = {
    pending: [],
    render() {
        const prev = $("photoPreview");
        if (!prev) return;
        prev.innerHTML = this.pending.map((p, i) => `
          <div class="photo-prev">
            <img src="${esc(p.url)}" alt="Photo ${i + 1}">
            <button type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">&times;</button>
          </div>`).join("");
    },
    async add(files) {
        for (const f of files) {
            if (this.pending.length >= 3) {
                toast("You can add up to 3 photos.");
                break;
            }
            if (!f || !f.type || !f.type.startsWith("image/")) {
                toast(`${f && f.name ? f.name : "File"} is not an image.`);
                continue;
            }
            try {
                const blob = await resizeImage(f);
                this.pending.push({ blob, url: URL.createObjectURL(blob) });
            } catch {
                toast(`Could not read ${f && f.name ? f.name : "file"}.`);
            }
        }
        this.render();
    },
    async saveAll() {
        const ids = [];
        try {
            for (const p of this.pending) {
                const id = "ph-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
                await PhotoDB.put(id, p.blob);
                ids.push(id);
            }
        } catch {
            toast("Photos could not be saved in this browser. The report was sent without them.");
        }
        return ids;
    },
    clear() {
        this.pending.forEach(p => {
            if (p && p.url) URL.revokeObjectURL(p.url);
        });
        this.pending = [];
        if ($("photoPreview")) this.render();
    },
    init() {
        const drop = $("photoDrop");
        if (!drop || drop.dataset.photoBound) return;
        drop.dataset.photoBound = "1";

        const pick = () => $("photoInput") && $("photoInput").click();
        drop.addEventListener("click", e => {
            if (!e.target.closest("button")) pick();
        });
        drop.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick();
            }
        });
        ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => {
            e.preventDefault();
            drop.classList.add("over");
        }));
        ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => {
            e.preventDefault();
            drop.classList.remove("over");
        }));
        drop.addEventListener("drop", e => {
            if (e.dataTransfer && e.dataTransfer.files) this.add([...e.dataTransfer.files]);
        });
        if ($("photoInput")) {
            $("photoInput").addEventListener("change", e => {
                this.add([...e.target.files]);
                e.target.value = "";
            });
        }
        if ($("photoCamera")) {
            $("photoCamera").addEventListener("change", e => {
                this.add([...e.target.files]);
                e.target.value = "";
            });
        }
        if ($("photoCamBtn")) {
            $("photoCamBtn").addEventListener("click", () => $("photoCamera") && $("photoCamera").click());
        }
        if ($("photoGalBtn")) {
            $("photoGalBtn").addEventListener("click", pick);
        }
        if ($("photoPreview")) {
            $("photoPreview").addEventListener("click", e => {
                const b = e.target.closest("[data-rm]");
                if (!b) return;
                const [p] = this.pending.splice(+b.dataset.rm, 1);
                if (p && p.url) URL.revokeObjectURL(p.url);
                this.render();
            });
        }
    }
};

function initPhotoViewer() {
    if (document.body.dataset.photoViewerBound) return;
    document.body.dataset.photoViewerBound = "1";

    let queued = false;
    new MutationObserver(() => {
        if (!queued) {
            queued = true;
            queueMicrotask(() => {
                queued = false;
                hydratePhotos(document);
            });
        }
    }).observe(document.body, { childList: true, subtree: true });

    let lb = { ids: [], i: 0 };
    const show = async () => {
        if (!$("phImg") || !$("phCount") || !lb.ids.length) return;
        $("phImg").src = await photoUrl(lb.ids[lb.i]);
        $("phCount").textContent = `Photo ${lb.i + 1} of ${lb.ids.length}`;
        if ($("phPrev")) $("phPrev").classList.toggle("d-none", lb.ids.length < 2);
        if ($("phNext")) $("phNext").classList.toggle("d-none", lb.ids.length < 2);
    };

    document.addEventListener("click", e => {
        const t = e.target.closest(".photo-thumb");
        if (!t || !t.parentElement) return;
        lb.ids = [...t.parentElement.querySelectorAll(".photo-thumb")].map(x => x.dataset.photo);
        lb.i = Math.max(0, lb.ids.indexOf(t.dataset.photo));
        const go = () => {
            show();
            if ($("photoModal")) bootstrap.Modal.getOrCreateInstance("#photoModal").show();
        };
        const open = document.querySelector(".modal.show");
        if (open) {
            open.addEventListener("hidden.bs.modal", go, { once: true });
            bootstrap.Modal.getOrCreateInstance(open).hide();
        } else {
            go();
        }
    });

    if ($("phPrev")) {
        $("phPrev").addEventListener("click", () => {
            if (!lb.ids.length) return;
            lb.i = (lb.i - 1 + lb.ids.length) % lb.ids.length;
            show();
        });
    }
    if ($("phNext")) {
        $("phNext").addEventListener("click", () => {
            if (!lb.ids.length) return;
            lb.i = (lb.i + 1) % lb.ids.length;
            show();
        });
    }

    hydratePhotos(document);
}

const getAdminsList = () => {
    try {
        const parsed = JSON.parse(localStorage.getItem("fixit_admins"));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};
const saveAdminsList = l => localStorage.setItem("fixit_admins", JSON.stringify(l));
const currentAdminObj = () => {
    const u = sessionStorage.getItem("fixit_admin_session");
    if (!u) return null;
    return getAdminsList().find(a => a.username === u) || null;
};

const Personnel = {
    all() {
        const adm = currentAdminObj();
        if (!adm) return [];
        if (!Array.isArray(adm.personnel)) {
            adm.personnel = [];
            const list = getAdminsList();
            const idx = list.findIndex(a => a.username === adm.username);
            if (idx !== -1) {
                list[idx] = adm;
                saveAdminsList(list);
            }
        }
        return adm.personnel;
    },
    save(items) {
        const adm = currentAdminObj();
        if (!adm) return;
        const list = getAdminsList();
        const idx = list.findIndex(a => a.username === adm.username);
        if (idx !== -1) {
            list[idx].personnel = Array.isArray(items) ? items : [];
            saveAdminsList(list);
        }
    },
    add(entry = {}) {
        const items = this.all();
        const rec = {
            id: nextPrefixedId(items, "PS", 3),
            name: String(entry.name || "").trim(),
            role: String(entry.role || "").trim() || "Maintenance Staff",
            status: entry.status || "Present"
        };
        items.push(rec);
        this.save(items);
        return rec;
    },
    update(id, patch = {}) {
        const items = this.all().map(x => x.id === id ? { ...x, ...patch } : x);
        this.save(items);
    },
    remove(id) {
        this.save(this.all().filter(x => x.id !== id));
    },
    labelOf(p) {
        if (!p) return "";
        const name = String(p.name || "").trim();
        const role = String(p.role || "").trim();
        return role && name !== role ? `${name} (${role})` : name;
    }
};

const Staff = {
    all() {
        return Personnel.all()
            .filter(p => p.status !== "On Leave")
            .map(p => Personnel.labelOf(p));
    },
    add() { },
    remove(n) {
        const target = Personnel.all().find(p => p.name === n || Personnel.labelOf(p) === n);
        if (target) Personnel.remove(target.id);
    }
};

function populateAssigneeSelect() {
    const sel = $("rAssignee");
    if (!sel) return;
    const isFamo = currentPortalSource() === "famo";
    const wrap = sel.closest(".col-sm-6, .col-md-6, .mb-3");
    if (wrap) wrap.classList.toggle("d-none", !isFamo);
    if (!isFamo) {
        sel.value = "";
        return;
    }
    const labels = Personnel.all()
        .filter(p => p.status === "Present")
        .map(p => Personnel.labelOf(p));
    sel.innerHTML = `<option value="">Unassigned</option>` +
        labels.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
}

const mutateRoomAssets = (mutator) => {
    const raw = RoomAssets.rawAll();
    const changed = mutator(raw);
    if (changed) {
        const normalized = raw.map(item => normalizeRoomAsset(item));
        localStorage.setItem("fixit_room_assets", JSON.stringify(normalized));
        return normalized;
    }
    return raw;
};

function initReportForm(afterSave) {
    const form = document.getElementById("ticketForm");
    const rm = document.getElementById("reportModal");
    if (!form || !rm) return;
    let openDoneAfterHide = false;

    const syncId = bindRole("role", "idWrap", "idNo");

    const configureModalIdentity = () => {
        populateAssigneeSelect();
        const isOfficePortal = currentPortalSource() === "admin_office" || currentPortalSource() === "famo";
        const lock = el => {
            el.setAttribute("aria-readonly", "true");
            el.tabIndex = -1;
            el.classList.add("locked");
            if (el.tagName !== "SELECT") el.readOnly = true;
        };

        if (isOfficePortal) {
            if ($("role")) $("role").required = false;
            if ($("idNo")) {
                $("idNo").required = false;
                $("idNo").value = "";
            }
            const name = (sessionStorage.getItem("fixit_admin_name") || "").trim()
                || (currentPortalSource() === "admin_office" ? "Admin Office" : "Maintenance office");
            const sub = currentPortalSource() === "admin_office"
                ? "Admin Office"
                : "Facility Management Office";
            if ($("reporter")) {
                $("reporter").required = true;
                $("reporter").value = name;
                lock($("reporter"));
            }
            fillChip("whoChip", name, sub);
            return;
        }

        if ($("role")) {
            const u = currentUser();
            if (!u) return;
            $("role").value = u.role;
            $("role").dispatchEvent(new Event("change"));
            $("reporter").value = u.name;
            $("idNo").value = u.idNo;
            [$("role"), $("reporter"), $("idNo")].forEach(lock);
            fillChip("whoChip", u.name, `${u.role} \u00b7 ${u.idNo}`);
        } else if ($("reporter")) {
            const n = sessionStorage.getItem("fixit_admin_name");
            const sub = currentPortalSource() === "admin_office" ? "Admin Office" : "Facility Management Office";
            if (n) {
                $("reporter").value = n;
                lock($("reporter"));
                fillChip("whoChip", n, sub);
            }
        }
    };

    if (!rm.dataset.reportFormBound) {
        rm.dataset.reportFormBound = "1";

        rm.addEventListener("hidden.bs.modal", () => {
            const shouldOpenDone = openDoneAfterHide;
            openDoneAfterHide = false;
            form.reset();
            form.classList.remove("was-validated");
            syncId();
            configureModalIdentity();
            Photos.clear();
            if (shouldOpenDone && $("doneModal")) {
                bootstrap.Modal.getOrCreateInstance("#doneModal").show();
            }
        });

        form.addEventListener("submit", async e => {
            e.preventDefault();
            configureModalIdentity();
            if (!form.checkValidity()) { form.classList.add("was-validated"); return; }
            const d = Object.fromEntries(new FormData(form));
            const photoIds = await Photos.saveAll();
            const source = currentPortalSource();
            const isOfficePortal = source === "admin_office" || source === "famo";
            const assignee = source === "famo" ? (d.assignee || "").trim() : "";
            const status = source === "famo" && assignee && (!d.status || d.status === "Pending")
                ? "In progress"
                : (d.status || "Pending");
            const reporterName = (d.reporter || "").trim()
                || (sessionStorage.getItem("fixit_admin_name") || "").trim()
                || (source === "admin_office" ? "Admin Office" : "Maintenance office");
            const baseNote = !isOfficePortal && d.role
                ? `Reported by ${reporterName} (${d.role})`
                : `Logged by ${reporterName}${d.via ? " - found by " + d.via.toLowerCase() : ""}${d.onBehalf && d.onBehalf.trim() ? ", reported by " + d.onBehalf.trim() : ""}`;
            const note = assignee ? `${baseNote} · Assigned to ${assignee}` : baseNote;

            const t = Store.add({
                source,
                title: (d.title || "").trim(),
                building: (d.building || "").trim(),
                location: (d.location || "").trim(),
                category: d.category || "Other",
                urgency: d.urgency || "Medium",
                description: (d.description || "").trim(),
                role: isOfficePortal ? "Office" : (d.role || "Student"),
                reporter: reporterName,
                idNo: isOfficePortal ? "" : (d.idNo || "").trim(),
                via: d.via || "",
                status,
                assignee,
                fixedAt: null,
                photos: photoIds,
                onBehalf: (d.onBehalf || "").trim(),
                reporterUser: sessionStorage.getItem("fixit_admin_session") || ""
            }, note);

            if (!isResolvedStatus(t.status)) {
                const qty = parseReportQuantity(`${t.title} ${t.description}`, d.qty);
                let deductionResult = { deducted: 0, asset: null };
                mutateRoomAssets((raw) => {
                    deductionResult = applyTicketDeduction(raw, t, qty);
                    return deductionResult.deducted > 0;
                });
                if (deductionResult.deducted > 0 && deductionResult.asset) {
                    const updatedTickets = Store.rawAll().map((x) =>
                        x.id === t.id
                            ? { ...x, affectedAssetId: t.affectedAssetId, deductedQty: t.deductedQty }
                            : x
                    );
                    localStorage.setItem("fixit_tickets", JSON.stringify(updatedTickets));
                    const assetLabel = getRoomAssetName(deductionResult.asset) || deductionResult.asset.id;
                    Log.add({
                        kind: "room_asset",
                        ref: deductionResult.asset.id,
                        text: `${deductionResult.asset.id} (${assetLabel}) - Deducted ${deductionResult.deducted} ${deductionResult.asset.unit || "pcs"} as broken from report ${t.id}`
                    }, "admin_office");
                    window.dispatchEvent(new Event("storage"));
                }
            }

            if (!isOfficePortal && d.role) {
                localStorage.setItem("fixit_me", JSON.stringify({ name: reporterName, idNo: (d.idNo || "").trim() }));
            }
            if ($("lastId")) $("lastId").textContent = t.id;
            if ($("lastName")) $("lastName").textContent = reporterName.split(" ")[0];
            if ($("lastTitle")) $("lastTitle").textContent = t.title;
            if ($("lastPlace")) $("lastPlace").textContent = `${t.building} - ${t.location}`;
            if ($("lastStatus")) $("lastStatus").innerHTML = badge(t.status);
            if ($("copyId")) $("copyId").textContent = "Copy";
            if (typeof window.renderTickets === "function") window.renderTickets();
            if (typeof afterSave === "function") afterSave(t);
            openDoneAfterHide = true;
            bootstrap.Modal.getOrCreateInstance(rm).hide();
        });

        rm.addEventListener("show.bs.modal", () => {
            openDoneAfterHide = false;
            configureModalIdentity();
        });
        Photos.init();
        if ($("copyId")) {
            $("copyId").addEventListener("click", async e => {
                const id = $("lastId") ? $("lastId").textContent : "";
                try { await navigator.clipboard.writeText(id); e.target.textContent = "Copied"; }
                catch { e.target.textContent = "Press Ctrl+C"; }
            });
        }
        rm.addEventListener("shown.bs.modal", () => { if ($("title")) $("title").focus(); });
    }
}

/* ---------- Student page ---------- */
function initStudent() {
    const body = document.getElementById("clDmgRows") || document.getElementById("rows");
    const histBody = document.getElementById("clientDamageHistRows");
    const search = document.getElementById("clDmgSearch") || document.getElementById("search");
    const statusFilter = document.getElementById("clDmgStatus") || document.getElementById("fStatus");
    const urgFilter = document.getElementById("clFUrg");
    const histSearch = document.getElementById("clientHistSearch");
    if (!body || !search) return;

    function render() {
        const u = currentUser();
        const q = search.value.trim().toLowerCase();
        const st = statusFilter ? statusFilter.value : "";
        const urg = urgFilter ? urgFilter.value : "";
        const allActive = Store.all().filter(t => !t.archived && isClientTicket(t) && u && (
            (t.idNo && t.idNo === u.idNo) ||
            (!t.idNo && t.reporter === u.name)
        ));

        const openList = allActive.filter(t => t.status !== "Fixed");
        const fixedAll = allActive.filter(t => t.status === "Fixed");

        if ($("clTotal")) $("clTotal").textContent = allActive.length;
        if ($("clOpen")) $("clOpen").textContent = openList.length;
        if ($("clFixed")) $("clFixed").textContent = fixedAll.length;

        const effectiveStatus = st === "Fixed" ? "" : st;
        const list = openList.filter(t =>
            (!effectiveStatus || t.status === effectiveStatus) &&
            (!urg || t.urgency === urg) &&
            (!q || (t.id + t.title + t.building + t.location).toLowerCase().includes(q))
        );

        body.innerHTML = list.length ? list.map(t => {
            const canCancel = t.status !== "Fixed" && t.status !== "Cancelled";
            return `
      <tr>
        <td>${tlBtn("t", t.id)}</td>
        <td><div class="fw-semibold">${esc(t.title)}</div><div class="small text-secondary">${esc(t.building)} &ndash; ${esc(t.location)}</div>${photoStrip(t)}</td>
        <td class="urg-${t.urgency}">${t.urgency}</td>
        <td>${badge(t.status)}${t.assignee ? `<div class="small text-secondary mt-1">Assigned to ${esc(t.assignee)}</div>` : ""}</td>
        <td class="small text-secondary">${fmt(t.createdAt)}</td>
        <td class="text-end text-nowrap">${canCancel ? `<button type="button" class="btn btn-sm btn-outline-danger" data-act="cancel-report" data-id="${t.id}">Cancel report</button>` : ""}</td>
      </tr>`;
        }).join("")
            : `<tr><td colspan="6" class="empty">${u ? "No active damage reports match your filters." : "Log in to view your submitted damage reports."}</td></tr>`;

        if (histBody) {
            const hq = (histSearch ? histSearch.value : "").trim().toLowerCase();
            const fixedList = fixedAll.filter(t =>
                !hq || (t.id + t.title + t.building + t.location).toLowerCase().includes(hq));
            histBody.innerHTML = fixedList.length ? fixedList.map(t => `
      <tr>
        <td>${tlBtn("t", t.id)}</td>
        <td><div class="fw-semibold">${esc(t.title)}</div><div class="small text-secondary">${esc(t.building)} &ndash; ${esc(t.location)}</div>${photoStrip(t)}</td>
        <td>${badge(t.status)}${t.assignee ? `<div class="small text-secondary mt-1">Assigned to ${esc(t.assignee)}</div>` : ""}</td>
        <td class="small text-secondary">${fmt(t.createdAt)}</td>
        <td class="small text-secondary">${t.fixedAt ? fmt(t.fixedAt) : "-"}</td>
      </tr>`).join("")
                : `<tr><td colspan="5" class="empty">${u ? "No fixed damage reports in history yet." : "Log in to view your fixed damage report history."}</td></tr>`;
        }
    }

    if (!body.dataset.cancelBound) {
        body.dataset.cancelBound = "1";
        body.addEventListener("click", e => {
            const btn = e.target.closest("button[data-act='cancel-report']");
            if (!btn) return;
            const u = currentUser();
            const id = btn.dataset.id;
            const t = Store.all().find(x => x.id === id && !x.archived && isClientTicket(x) && u && (
                (x.idNo && x.idNo === u.idNo) || (!x.idNo && x.reporter === u.name)
            ));
            if (!t || t.status === "Fixed") return;

            const finalizeCancel = reason => {
                let restoredInfo = null;
                mutateRoomAssets(raw => {
                    const copy = { ...t };
                    const res = restoreTicketDeduction(raw, copy);
                    if (res.restored > 0 && res.asset) {
                        restoredInfo = { restored: res.restored, asset: res.asset };
                        return true;
                    }
                    return false;
                });
                if (restoredInfo && restoredInfo.asset) {
                    const assetLabel = getRoomAssetName(restoredInfo.asset) || restoredInfo.asset.id;
                    Log.add({
                        kind: "room_asset",
                        ref: restoredInfo.asset.id,
                        text: `${restoredInfo.asset.id} (${assetLabel}) - Restored ${restoredInfo.restored} ${restoredInfo.asset.unit || "pcs"} after cancelling ${id}`
                    }, "admin_office");
                }
                (t.photos || []).forEach(p => {
                    revokePhotoUrl(p);
                    PhotoDB.remove(p).catch(() => { });
                });
                const note = reason
                    ? `Cancelled by ${u.name}: ${reason}`
                    : `Cancelled by ${u.name}`;
                Store.remove(id, note);
                toast(`${id} cancelled`);
                render();
                window.dispatchEvent(new Event("storage"));
            };

            if ($("cancelReportModal") && typeof openCancelReportModal === "function") {
                openCancelReportModal({
                    ticket: t,
                    actorLabel: `Requested by ${u.name}`,
                    onConfirm: finalizeCancel
                });
            } else if (typeof openConfirmDelete === "function" && $("confirmDelModal")) {
                openConfirmDelete({
                    title: `Cancel report ${id}?`,
                    item: `${id} - ${t.title}`,
                    desc: "This removes your open damage report and records the cancellation in the activity log.",
                    btnText: "Cancel report",
                    onConfirm: () => finalizeCancel("")
                });
            } else {
                finalizeCancel("");
            }
        });
    }

    initReportForm(render);
    search.addEventListener("input", render);
    if (statusFilter) statusFilter.addEventListener("change", render);
    if (urgFilter) urgFilter.addEventListener("change", render);
    if (histSearch) histSearch.addEventListener("input", render);
    window.addEventListener("storage", render);
    window.addEventListener("authchange", render);
    render();
}

/* ---------- Client: borrow & return assets ---------- */
function initBorrowClient() {
    const borrowBody = $("borrowRows"), myLoanBody = $("myLoanRows"), bSearch = $("bSearch");
    const bModalEl = $("borrowModal"), bForm = $("borrowForm"), bSelect = $("bAssetSelect"), bQty = $("bQtyInput"), bHint = $("bAvailHint");
    if (!borrowBody || !myLoanBody) return;

    const isOfficeItem = a => {
        const sc = (a.scope || a.office || "").toLowerCase();
        return sc === "admin_office" || sc === "";
    };
    const officeItemsAll = () => Assets.rawAll().filter(isOfficeItem);
    const officeItemOf = id => officeItemsAll().find(a => a.id === id);
    const loansForUser = u => Loans.all().filter(l => u && (l.borrowerId === u.idNo || (!l.borrowerId && l.borrowerName === u.name)));
    const availableAssets = () => officeItemsAll().filter(a => !a.archived && (Number(a.qty) || 0) > 0);

    const patchOfficeAssetQty = (id, newQty, noteText) => {
        const raw = Assets.rawAll();
        const idx = raw.findIndex(a => a.id === id && isOfficeItem(a));
        if (idx === -1) return null;
        const safeQty = Math.max(0, Number(newQty) || 0);
        const updated = {
            ...raw[idx],
            qty: safeQty,
            updatedAt: Date.now(),
            events: (raw[idx].events || []).concat({ ts: Date.now(), text: noteText })
        };
        raw[idx] = updated;
        localStorage.setItem("fixit_assets", JSON.stringify(raw));
        Log.add({ kind: "asset", ref: updated.id, text: `${updated.id} (${recordLabelOf(updated)}) - ${noteText}` }, "admin_office");
        return updated;
    };

    const renderBorrowable = () => {
        const q = (bSearch ? bSearch.value : "").trim().toLowerCase();
        const list = availableAssets().filter(a =>
            !q || ((a.id || "") + " " + (a.name || a.article || "") + " " + (a.tag || a.newPropNo || a.oldPropNo || "") + " " + (a.location || roomLabelOf(a)) + " " + (a.category || a.assetType || "")).toLowerCase().includes(q));
        borrowBody.innerHTML = list.length ? list.map(a => {
            const itemName = a.name || a.article || "";
            const itemCode = a.tag || a.newPropNo || a.oldPropNo || a.id;
            const itemLoc = a.location || roomLabelOf(a) || "Admin Office";
            const itemCat = a.category || a.assetType || "";
            return `
          <tr>
            <td><span class="tid">${esc(itemCode)}</span><div class="small text-secondary">${esc(a.id)}</div></td>
            <td><div class="fw-semibold">${esc(itemName)}</div><div class="small text-secondary">${esc(itemCat)}</div></td>
            <td class="fw-semibold">${Number(a.qty) || 0} <span class="small text-secondary fw-normal">${esc(a.unit || "pcs")}</span></td>
            <td class="small">${esc(itemLoc)}</td>
          </tr>`;
        }).join("")
            : `<tr><td colspan="4" class="empty">No available items match right now.</td></tr>`;
    };

    const renderMyLoans = () => {
        const u = currentUser();
        const list = loansForUser(u);
        myLoanBody.innerHTML = list.length ? list.map(l => {
            const liveItem = officeItemOf(l.assetId);
            const displayName = liveItem ? (liveItem.name || liveItem.article || l.itemName) : l.itemName;
            const displayCode = liveItem ? (liveItem.tag || liveItem.newPropNo || liveItem.oldPropNo || liveItem.id) : l.assetId;
            const shownQty = Number.isFinite(Number(l.qty)) ? Number(l.qty) : 0;

            let actionBtns = "";
            if (l.status === "Borrowed") {
                actionBtns = `<button type="button" class="btn btn-sm btn-success" data-return="${esc(l.id)}">Return</button>`;
            } else if (l.status === "Pending") {
                actionBtns = `<button type="button" class="btn btn-sm btn-outline-secondary" data-cancel-loan="${esc(l.id)}">Cancel</button>`;
            }

            return `
          <tr>
            <td>${tlBtn("l", l.id)}</td>
            <td><div class="fw-semibold">${esc(displayName)}</div><div class="small text-secondary">${shownQty} ${esc(l.unit || "pcs")} &bull; ${esc(displayCode)}</div></td>
            <td>${badge(l.status)}</td>
            <td class="small">${fmt(l.createdAt)}</td>
            <td class="small">${l.returnedAt ? fmt(l.returnedAt) : "-"}</td>
            <td class="text-end text-nowrap">${actionBtns}</td>
          </tr>`;
        }).join("")
            : `<tr><td colspan="6" class="empty">You haven't borrowed any items yet.</td></tr>`;
    };

    const syncBorrowModalStock = () => {
        if (!bSelect || !bQty) return;
        const chosen = officeItemOf(bSelect.value);
        const availNow = chosen && !chosen.archived ? Math.max(0, Number(chosen.qty) || 0) : 0;
        const maxQty = Math.max(1, availNow);
        bQty.max = String(maxQty);
        if ((parseInt(bQty.value, 10) || 1) > maxQty) bQty.value = String(maxQty);
        if ((parseInt(bQty.value, 10) || 0) < 1) bQty.value = "1";
        if (bHint) {
            const locText = chosen ? (chosen.location || roomLabelOf(chosen) || "Admin Office") : "";
            bHint.textContent = chosen
                ? `${availNow} ${chosen.unit || "pcs"} available (${locText})`
                : "No items available to borrow.";
        }
    };

    const populateBorrowModal = () => {
        if (!bSelect || !bQty) return;
        const items = availableAssets();
        bSelect.innerHTML = items.length
            ? items.map(a => {
                const labelName = a.name || a.article || a.id;
                const labelCode = a.tag || a.newPropNo || a.oldPropNo || a.id;
                return `<option value="${esc(a.id)}">${esc(labelCode)} - ${esc(labelName)} (${Number(a.qty) || 0} ${esc(a.unit || "pcs")})</option>`;
            }).join("")
            : `<option value="">No available items</option>`;
        bSelect.disabled = items.length === 0;
        bQty.disabled = items.length === 0;
        bQty.value = "1";
        if (bForm) bForm.classList.remove("was-validated");
        syncBorrowModalStock();
    };

    const renderAll = () => { renderBorrowable(); renderMyLoans(); };

    if (bModalEl) {
        bModalEl.addEventListener("show.bs.modal", populateBorrowModal);
    }
    if (bSelect) {
        bSelect.addEventListener("change", syncBorrowModalStock);
    }
    if (bForm) {
        bForm.addEventListener("submit", e => {
            e.preventDefault();
            const u = currentUser();
            if (!u) { toast("Please log in first."); return; }
            const assetId = bSelect ? bSelect.value : "";
            const asset = officeItemOf(assetId);
            const avail = asset && !asset.archived ? Math.max(0, Number(asset.qty) || 0) : 0;
            const qty = parseInt(bQty ? bQty.value : "0", 10) || 0;

            if (bQty) bQty.setCustomValidity(qty < 1 || qty > avail ? "range" : "");
            if (!bForm.checkValidity() || !asset || avail < 1) {
                bForm.classList.add("was-validated");
                return;
            }

            const itemName = asset.name || asset.article || asset.id;
            const note = `Requested ${qty} ${asset.unit || "pcs"} by ${u.name} (${u.idNo}) — Pending FAMO approval`;
            const loan = Loans.add({
                assetId: asset.id,
                itemName,
                unit: asset.unit || "pcs",
                qty,
                borrowerName: u.name,
                borrowerId: u.idNo,
                borrowerRole: u.role,
                status: "Pending",
                famoApprovedAt: null,
                officeApprovedAt: null,
                returnedAt: null
            }, note);

            localStorage.setItem("campuscare_borrow_notify", JSON.stringify({
                ts: Date.now(),
                loanId: loan.id,
                stage: "submitted_to_famo"
            }));

            bootstrap.Modal.getOrCreateInstance(bModalEl).hide();
            toast(`Request ${loan.id} submitted for FAMO approval`);
            renderAll();
            window.dispatchEvent(new Event("loanschange"));
            window.dispatchEvent(new Event("storage"));
        });
    }

    myLoanBody.addEventListener("click", e => {
        const cancelBtn = e.target.closest("button[data-cancel-loan]");
        if (cancelBtn) {
            const loanId = cancelBtn.dataset.cancelLoan;
            const loan = Loans.all().find(x => x.id === loanId);
            if (!loan || loan.status !== "Pending") return;
            const u = currentUser();
            const whoTxt = u ? `${u.name} (${u.idNo})` : (loan.borrowerName || "Borrower");
            Loans.patch(loanId, { status: "Cancelled" }, `Cancelled pending borrow request by ${whoTxt}`);
            toast(`Cancelled request ${loanId}`);
            renderAll();
            window.dispatchEvent(new Event("loanschange"));
            window.dispatchEvent(new Event("storage"));
            return;
        }

        const btn = e.target.closest("button[data-return]");
        if (!btn) return;
        const loanId = btn.dataset.return;
        const loan = Loans.all().find(x => x.id === loanId);
        if (!loan || loan.status !== "Borrowed") return;
        const u = currentUser();
        const whoTxt = u ? `${u.name} (${u.idNo})` : (loan.borrowerName || "Borrower");
        const parsedQty = Number(loan.qty);
        const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
        const unitTxt = loan.unit || "pcs";
        const asset = officeItemOf(loan.assetId);

        if (asset && asset.archived) {
            const archNote = `Returned ${qty} ${unitTxt} by ${whoTxt} (asset is archived; stock not restocked)`;
            Loans.patch(loanId, { status: "Returned", returnedAt: Date.now() }, archNote);
        } else {
            const note = `Returned ${qty} ${unitTxt} by ${whoTxt}`;
            if (asset && qty > 0) {
                patchOfficeAssetQty(asset.id, Math.max(0, Number(asset.qty) || 0) + qty, note);
            }
            Loans.patch(loanId, { status: "Returned", returnedAt: Date.now() }, note);
        }

        toast(`Returned ${loan.itemName}`);
        renderAll();
        window.dispatchEvent(new Event("loanschange"));
        window.dispatchEvent(new Event("storage"));
    });

    if (bSearch) bSearch.addEventListener("input", renderBorrowable);
    document.addEventListener("shown.bs.tab", e => {
        const target = e.target?.getAttribute("data-bs-target");
        if ((target === "#sub-tabBorrowRequests" || target === "#tabInventory") && typeof window.renderBorrowRequests === "function") {
            window.renderBorrowRequests();
        }
    });
    window.addEventListener("loanschange", renderAll);
    window.addEventListener("storage", renderAll);
    window.addEventListener("authchange", renderAll);
    renderAll();
}

const ADMIN_TABS = {
    famo: ["#tabClean", "#tabSupplies", "#tabInventory", "#tabPersonnel", "#tabTickets", "#tabReports", "#tabHistory"],
    admin_office: ["#tabInventory", "#tabAssets", "#tabTickets", "#tabReports"]
};

function applyAdminTabVisibility() {
    const page = document.body.dataset.page;
    const allowed = ADMIN_TABS[page];
    if (!allowed) return;

    const allTargets = ["#tabClean", "#tabAssets", "#tabReports", "#tabHistory", "#tabPersonnel", "#tabTickets", "#tabInventory"];
    allTargets.forEach(target => {
        const show = allowed.includes(target);
        document.querySelectorAll(`#adminTabs [data-bs-target="${target}"]`).forEach(el => {
            el.closest(".nav-item")?.classList.toggle("d-none", !show);
        });
        document.querySelectorAll(`#adminBottomNav [data-bs-target="${target}"]`).forEach(el => {
            el.classList.toggle("d-none", !show);
        });
    });

    const activeDesktop = document.querySelector("#adminTabs .nav-link.active");
    const activeTarget = activeDesktop?.getAttribute("data-bs-target");
    if (!activeTarget || !allowed.includes(activeTarget)) {
        const preferredTarget = page === "admin_office" && allowed.includes("#tabAssets")
            ? "#tabAssets"
            : allowed[0];
        const firstBtn = document.querySelector(`#adminTabs [data-bs-target="${preferredTarget}"]`);
        if (firstBtn) bootstrap.Tab.getOrCreateInstance(firstBtn).show();

        document.querySelectorAll("#adminBottomNav [data-main-nav]").forEach(btn => {
            const isFirst = btn.getAttribute("data-bs-target") === preferredTarget;
            btn.classList.toggle("active", isFirst);
            btn.setAttribute("aria-selected", isFirst);
        });
        updateMobileHead(preferredTarget);
    }
}

function adjustSharedAssetQty(assetId, delta, noteText, logScope = "admin_office") {
    const raw = Assets.rawAll();
    const idx = raw.findIndex(a => a.id === assetId);
    if (idx === -1) return { ok: false, reason: "Item not found in inventory.", item: null };

    const cur = raw[idx];
    const curQty = Math.max(0, Number(cur.qty) || 0);
    const nextQty = curQty + Number(delta);

    if (nextQty < 0) {
        return {
            ok: false,
            reason: `Insufficient stock for ${cur.name} (${curQty} ${cur.unit || "pcs"} available).`,
            item: cur
        };
    }

    const updated = {
        ...cur,
        qty: nextQty,
        updatedAt: Date.now(),
        events: (cur.events || []).concat({ ts: Date.now(), text: noteText })
    };
    raw[idx] = updated;
    localStorage.setItem("fixit_assets", JSON.stringify(raw));
    Log.add({ kind: "asset", ref: updated.id, text: `${updated.id} (${labelOf(updated)}) - ${noteText}` }, logScope);
    return { ok: true, item: updated };
}

function initBorrowApprovals() {
    const reqBody = $("borrowReqRows");
    if (!reqBody) return;

    const pageRole = (document.body.dataset.page || document.body.dataset.role || "").toLowerCase();
    const isFamoRole = pageRole === "famo";
    const isOfficeRole = pageRole === "admin_office";

    const getAllLoans = () => {
        try {
            const parsed = JSON.parse(localStorage.getItem("fixit_loans"));
            return Array.isArray(parsed) ? parsed : Loans.all();
        } catch {
            return Loans.all();
        }
    };

    const loanLabelOf = l => String(
        l?.itemName ||
        l?.article ||
        l?.assetId ||
        recordLabelOf(l) ||
        "Loan"
    ).trim();

    const patchLoanById = (id, patchObj, noteText) => {
        const list = getAllLoans();
        const idx = list.findIndex(x => x.id === id);
        if (idx === -1) return null;

        const updated = {
            ...list[idx],
            ...patchObj,
            updatedAt: Date.now()
        };
        if (noteText) {
            const by = sessionStorage.getItem("fixit_admin_name");
            const fullNote = by ? `${noteText} (by ${by})` : noteText;
            updated.events = (updated.events || []).concat({ ts: Date.now(), text: fullNote });
            Log.add(
                { kind: "loan", ref: updated.id, text: `${updated.id} (${loanLabelOf(updated)}) - ${fullNote}` },
                updated.scope || currentOfficeScope() || "admin_office"
            );
        }
        list[idx] = updated;
        localStorage.setItem("fixit_loans", JSON.stringify(list));
        return updated;
    };

    const deductInventoryForLoan = (loan, qty, unit) => {
        const raw = Assets.rawAll();
        const isOfficeItem = a => {
            const sc = (a.scope || a.office || "").toLowerCase();
            return sc === "admin_office" || sc === "";
        };
        const idx = raw.findIndex(a => a.id === loan.assetId && isOfficeItem(a));
        if (idx === -1) {
            return {
                ok: false,
                reason: `Item ${loan.itemName || loan.article || loan.assetId} was not found in Admin Office inventory.`
            };
        }

        const cur = raw[idx];
        const curName = cur.name || cur.article || cur.id;
        const curQty = Math.max(0, Number(cur.qty) || 0);
        if (curQty < qty) {
            return {
                ok: false,
                reason: `Insufficient stock for ${curName} (${curQty} ${cur.unit || unit} available).`
            };
        }

        const noteText = `Deducted ${qty} ${unit} for approved borrow request ${loan.id} (${loan.borrowerName || "Borrower"})`;
        const nextQty = curQty - qty;
        raw[idx] = {
            ...cur,
            qty: nextQty,
            updatedAt: Date.now(),
            events: (cur.events || []).concat({ ts: Date.now(), text: noteText })
        };
        localStorage.setItem("fixit_assets", JSON.stringify(raw));
        Log.add({ kind: "asset", ref: cur.id, text: `${cur.id} (${recordLabelOf(cur)}) - ${noteText}` }, "admin_office");
        return { ok: true, nextQty };
    };

    const renderRequests = () => {
        const allLoans = getAllLoans();

        const q = ($("borrowReqSearch") ? $("borrowReqSearch").value : "").trim().toLowerCase();
        const st = ($("borrowReqStatus") ? $("borrowReqStatus").value : "").trim();

        const filtered = allLoans.filter(l => {
            if (st && l.status !== st) return false;
            if (!q) return true;
            const hay = `${l.id || ""} ${l.borrowerName || ""} ${l.borrowerId || ""} ${l.itemName || ""} ${l.article || ""} ${l.assetId || ""} ${l.status || ""}`.toLowerCase();
            return hay.includes(q);
        });

        reqBody.innerHTML = filtered.length ? filtered.map(l => {
            const qty = Math.max(0, Number(l.qty) || 0);
            const unit = l.unit || "pcs";
            const itemTitle = l.itemName || l.article || l.assetId;
            let actionsHtml = "";

            if (l.status === "Pending") {
                if (isFamoRole) {
                    actionsHtml = `
                        <button type="button" class="btn btn-sm btn-success" data-bact="famo-approve" data-id="${esc(l.id)}">Approve by FAMO</button>
                        <button type="button" class="btn btn-sm btn-outline-danger" data-bact="reject" data-id="${esc(l.id)}">Reject</button>
                    `;
                } else if (isOfficeRole) {
                    actionsHtml = `<span class="small text-secondary">Waiting for FAMO approval</span>`;
                }
            } else if (l.status === "Approved by FAMO") {
                if (isOfficeRole) {
                    actionsHtml = `
                        <button type="button" class="btn btn-sm btn-maroon" data-bact="office-approve" data-id="${esc(l.id)}">Approve</button>
                        <button type="button" class="btn btn-sm btn-outline-danger" data-bact="reject" data-id="${esc(l.id)}">Reject</button>
                    `;
                } else {
                    actionsHtml = `<span class="small text-secondary">Notified Admin Office</span>`;
                }
            } else if (l.status === "Borrowed") {
                actionsHtml = `<span class="small text-secondary">Checked out (${qty} ${esc(unit)} deducted)</span>`;
            }

            return `
                <tr>
                    <td>${tlBtn("l", l.id)}</td>
                    <td>
                        <div class="fw-semibold">${esc(l.borrowerName || "Borrower")}</div>
                        <div class="small text-secondary">${esc(l.borrowerRole || "")}${l.borrowerId ? " · " + esc(l.borrowerId) : ""}</div>
                    </td>
                    <td>
                        <div class="fw-semibold">${esc(itemTitle)}</div>
                        <div class="small text-secondary">${qty} ${esc(unit)}${l.purpose ? " · " + esc(l.purpose) : ""}</div>
                    </td>
                    <td>${badge(l.status)}</td>
                    <td class="small text-secondary">${fmt(l.createdAt)}</td>
                    <td class="text-end text-nowrap">${actionsHtml}</td>
                </tr>
            `;
        }).join("") : `<tr><td colspan="6" class="empty">No borrow requests match your filters.</td></tr>`;
    };

    window.renderBorrowRequests = renderRequests;

    if (!reqBody.dataset.bound) {
        reqBody.dataset.bound = "1";
        reqBody.addEventListener("click", e => {
            const btn = e.target.closest("button[data-bact]");
            if (!btn) return;
            const { bact, id } = btn.dataset;
            const loan = getAllLoans().find(x => x.id === id);
            if (!loan) return;

            const qty = Math.max(1, parseInt(loan.qty, 10) || 1);
            const unit = loan.unit || "pcs";
            const actor = sessionStorage.getItem("fixit_admin_name") || (isFamoRole ? "FAMO" : "Admin Office");
            const itemTitle = loan.itemName || loan.article || loan.assetId;

            if (bact === "famo-approve" && loan.status === "Pending") {
                patchLoanById(
                    id,
                    { status: "Approved by FAMO", famoApprovedAt: Date.now() },
                    `Approved by FAMO (${actor}) — Notified Admin Office`
                );
                if (typeof toast === "function") {
                    toast(`${id} marked as Approved by FAMO. Admin Office notified.`);
                }
                renderRequests();
                window.dispatchEvent(new Event("loanschange"));
                window.dispatchEvent(new Event("storage"));
                return;
            }

            if (bact === "office-approve" && loan.status === "Approved by FAMO") {
                const res = deductInventoryForLoan(loan, qty, unit);
                if (!res.ok) {
                    if (typeof toast === "function") toast(res.reason);
                    return;
                }
                patchLoanById(
                    id,
                    {
                        status: "Borrowed",
                        officeApprovedAt: Date.now(),
                        deductedQty: qty
                    },
                    `Final approval by Admin Office (${actor}) — Deducted ${qty} ${unit} from inventory`
                );
                if (typeof toast === "function") {
                    toast(`${id} approved. Deducted ${qty} ${unit} from ${itemTitle}.`);
                }
                renderRequests();
                if (typeof window.renderTickets === "function") window.renderTickets();
                window.dispatchEvent(new Event("loanschange"));
                window.dispatchEvent(new Event("storage"));
                return;
            }

            if (bact === "reject" && (loan.status === "Pending" || loan.status === "Approved by FAMO")) {
                patchLoanById(
                    id,
                    { status: "Rejected", rejectedAt: Date.now() },
                    `Rejected by ${actor}`
                );
                if (typeof toast === "function") {
                    toast(`${id} (${itemTitle}) was rejected by ${actor}.`);
                }
                renderRequests();
                window.dispatchEvent(new Event("loanschange"));
                window.dispatchEvent(new Event("storage"));
            }
        });
    }

    if ($("borrowReqSearch") && !$("borrowReqSearch").dataset.bound) {
        $("borrowReqSearch").dataset.bound = "1";
        $("borrowReqSearch").addEventListener("input", renderRequests);
    }
    if ($("borrowReqStatus") && !$("borrowReqStatus").dataset.bound) {
        $("borrowReqStatus").dataset.bound = "1";
        $("borrowReqStatus").addEventListener("change", renderRequests);
    }

    if (!window.__borrowApprovalsSyncBound) {
        window.__borrowApprovalsSyncBound = true;
        window.addEventListener("storage", e => {
            if (!e || !e.key || e.key === "fixit_loans" || e.key === "fixit_assets") {
                renderRequests();
            }
        });
        window.addEventListener("loanschange", renderRequests);
    }

    renderRequests();
}

/* ---------- Admin page ---------- */
function initAdmin() {
    const isOffice = document.body.dataset.page === "admin_office";
    const body = isOffice
        ? (document.getElementById("aoDmgRows") || document.getElementById("clDmgRows") || document.getElementById("rows"))
        : (document.getElementById("rows") || document.getElementById("aoDmgRows") || document.getElementById("clDmgRows"));
    const fixedBodies = isOffice
        ? [
            document.getElementById("officeSubFixedRows"),
            document.getElementById("officeFixedRows"),
            document.getElementById("clientDamageHistRows")
        ].filter(Boolean)
        : [
            document.getElementById("fixedHistRows"),
            document.getElementById("famoFixedRows"),
            document.getElementById("officeSubFixedRows")
        ].filter(Boolean);
    const fixedSearch = isOffice
        ? (document.getElementById("aoFixedHistSearch") || document.getElementById("clientHistSearch") || document.getElementById("fixedHistSearch"))
        : (document.getElementById("fixedHistSearch") || document.getElementById("aoFixedHistSearch"));
    const fStatus = isOffice
        ? (document.getElementById("aoDmgStatus") || document.getElementById("clDmgStatus") || document.getElementById("fStatus"))
        : (document.getElementById("fStatus") || document.getElementById("aoDmgStatus") || document.getElementById("clDmgStatus"));
    const fUrg = isOffice
        ? (document.getElementById("aoDmgUrg") || document.getElementById("clFUrg") || document.getElementById("fUrg"))
        : (document.getElementById("fUrg") || document.getElementById("aoDmgUrg") || document.getElementById("clFUrg"));
    const search = isOffice
        ? (document.getElementById("aoDmgSearch") || document.getElementById("clDmgSearch") || document.getElementById("search"))
        : (document.getElementById("search") || document.getElementById("aoDmgSearch") || document.getElementById("clDmgSearch"));

    if (!body || !fStatus || !fUrg || !search) {
        window.renderTickets = () => { };
        initReportForm(() => {
            if (typeof window.renderTickets === "function") window.renderTickets();
        });
        return;
    }

    function mineForOffice(list) {
        if (typeof isOfficeTicket === "function") {
            return list.filter(t => isOfficeTicket(t));
        }
        return list.filter(t =>
            t.source === "office" ||
            t.channel === "office" ||
            t.origin === "admin_office" ||
            (!t.reporterUser && !t.reporter)
        );
    }

    function ticketSearchHaystack(t) {
        return [
            t.id,
            t.title,
            t.article,
            t.building,
            t.room,
            t.location,
            t.category,
            t.reporter,
            t.assignee,
            t.description,
            t.newPropNo,
            t.oldPropNo
        ].filter(Boolean).join(" ").toLowerCase();
    }

    function renderFixedTable(targetBody, items, queryStr, emptyText, isOfficeView) {
        if (!targetBody) return;
        const fq = (queryStr || "").trim().toLowerCase();
        const filtered = items.filter(t => !fq || ticketSearchHaystack(t).includes(fq));
        targetBody.innerHTML = filtered.length ? filtered.map(t => {
            const locText = t.location || roomLabelOf(t) || "";
            return `
          <tr>
            <td>${tlBtn("t", t.id)}</td>
            <td><div class="fw-semibold">${esc(t.title || t.article || recordLabelOf(t))}</div>
                <div class="small text-secondary">${esc(t.building)}${locText ? " &ndash; " + esc(locText) : ""}${t.category ? " &bull; " + esc(t.category) : ""}</div>
                ${t.description ? `<div class="small mt-1">${esc(t.description)}</div>` : ""}${photoStrip(t)}</td>
            <td>${badge(t.status)}${t.assignee ? `<div class="small text-secondary mt-1">${isOfficeView ? "Fixed by" : "Assigned to"} ${esc(t.assignee)}</div>` : ""}</td>
            <td class="small text-secondary">${fmt(t.createdAt)}</td>
            <td class="small text-secondary">${t.fixedAt ? fmt(t.fixedAt) : fmt(t.updatedAt)}</td>
          </tr>`;
        }).join("")
            : `<tr><td colspan="5" class="empty">${emptyText}</td></tr>`;
    }

    function render() {
        const baseAll = Store.all().filter(t => !t.archived);
        const q = search.value.trim().toLowerCase();

        if (isOffice) {
            const mine = mineForOffice(baseAll);
            const openList = mine.filter(t => t.status !== "Fixed");
            const fixedList = mine.filter(t => t.status === "Fixed");

            if ($("cTotal")) $("cTotal").textContent = mine.length;
            if ($("cOpen")) $("cOpen").textContent = openList.length;
            if ($("cFixed")) $("cFixed").textContent = fixedList.length;
            if ($("clTotal")) $("clTotal").textContent = mine.length;
            if ($("clOpen")) $("clOpen").textContent = openList.length;
            if ($("clFixed")) $("clFixed").textContent = fixedList.length;

            const effectiveStatus = fStatus.value === "Fixed" ? "" : fStatus.value;
            const filteredOpen = openList.filter(t =>
                (!effectiveStatus || t.status === effectiveStatus) &&
                (!fUrg.value || t.urgency === fUrg.value) &&
                (!q || ticketSearchHaystack(t).includes(q))
            );

            body.innerHTML = filteredOpen.length ? filteredOpen.map(t => {
                const locText = t.location || roomLabelOf(t) || "";
                return `
              <tr>
                <td>${tlBtn("t", t.id)}</td>
                <td><div class="fw-semibold">${esc(t.title || t.article || recordLabelOf(t))}</div>
                    <div class="small text-secondary">${esc(t.building)}${locText ? " &ndash; " + esc(locText) : ""}${t.category ? " &bull; " + esc(t.category) : ""}</div>
                    ${t.description ? `<div class="small mt-1">${esc(t.description)}</div>` : ""}${photoStrip(t)}</td>
                <td class="urg-${t.urgency}">${t.urgency}</td>
                <td>${badge(t.status)}${t.assignee ? `<div class="small text-secondary mt-1">Assigned to ${esc(t.assignee)}</div>` : ""}</td>
                <td class="small text-secondary">${fmt(t.createdAt)}</td>
                <td class="text-end text-nowrap">
                  <button type="button" class="btn btn-sm btn-outline-danger" data-act="cancel-report" data-id="${t.id}">Cancel report</button>
                </td>
              </tr>`;
            }).join("")
                : `<tr><td colspan="6" class="empty">No active damage reports match your filters.</td></tr>`;

            fixedBodies.forEach(fb => {
                renderFixedTable(
                    fb,
                    fixedList,
                    fixedSearch ? fixedSearch.value : q,
                    "No fixed damage reports in your history yet.",
                    true
                );
            });
            return;
        }

        const openTickets = baseAll.filter(t => t.status !== "Fixed");
        const fixedTickets = baseAll.filter(t => t.status === "Fixed");

        if ($("cTotal")) $("cTotal").textContent = baseAll.length;
        if ($("cPending")) $("cPending").textContent = openTickets.filter(t => t.status === "Pending").length;
        if ($("cProg")) $("cProg").textContent = openTickets.filter(t => t.status === "In progress").length;
        if ($("cFixed")) $("cFixed").textContent = fixedTickets.length;

        const effectiveStatus = fStatus.value === "Fixed" ? "" : fStatus.value;
        const list = openTickets.filter(t =>
            (!effectiveStatus || t.status === effectiveStatus) &&
            (!fUrg.value || t.urgency === fUrg.value) &&
            (!q || ticketSearchHaystack(t).includes(q))
        );

        const sourceBadge = t => {
            if (isOfficeTicket(t)) return `<span class="badge text-bg-light border ms-1">Admin Office</span>`;
            if (t.source === "famo") return `<span class="badge text-bg-light border ms-1">FAMO</span>`;
            return roleBadge(t);
        };

        body.innerHTML = list.length ? list.map(t => {
            const locText = t.location || roomLabelOf(t) || "";
            return `
          <tr>
            <td>${tlBtn("t", t.id)}</td>
            <td><div class="fw-semibold">${esc(t.title || t.article || recordLabelOf(t))}${sourceBadge(t)}</div>
                <div class="small text-secondary">${esc(t.building)}${locText ? " &ndash; " + esc(locText) : ""}${t.category ? " &bull; " + esc(t.category) : ""}</div>
                ${t.description ? `<div class="small mt-1">${esc(t.description)}</div>` : ""}${photoStrip(t)}</td>
            <td class="small">${esc(t.onBehalf || t.reporter)}<br><span class="text-secondary">${t.onBehalf ? "Logged by " + esc(t.reporter) : esc(who(t))}</span></td>
            <td class="urg-${t.urgency}">${t.urgency}</td>
            <td>${badge(t.status)}<div class="small text-secondary mt-1">${fmt(t.updatedAt)}</div></td>
            <td class="small">${t.assignee ? esc(t.assignee) : '<span class="text-secondary">Unassigned</span>'}${repairChip(t)}</td>
            <td class="text-end">
              <div class="row-actions">
                <button class="btn btn-sm btn-outline-secondary" data-act="assign" data-id="${t.id}">${t.assignee ? "Reassign" : "Assign"}</button>
                <button class="btn btn-sm btn-outline-secondary" data-act="schedule" data-id="${t.id}">${t.repairDate ? "Reschedule" : "Schedule"}</button>
                ${t.status === "Pending" ? `<button class="btn btn-sm btn-outline-primary" data-act="In progress" data-id="${t.id}">Start work</button>` : ""}
                <button class="btn btn-sm btn-success${t.status === "Pending" ? "" : " span-2"}" data-act="Fixed" data-id="${t.id}">Mark as fixed</button>
                <button class="btn btn-sm btn-outline-danger span-2" data-act="delete" data-id="${t.id}" aria-label="Archive ${t.id}">Archive</button>
              </div>
            </td>
          </tr>`;
        }).join("")
            : `<tr><td colspan="7" class="empty">No active damage reports match these filters.</td></tr>`;

        fixedBodies.forEach(fb => {
            renderFixedTable(
                fb,
                fixedTickets,
                fixedSearch ? fixedSearch.value : q,
                "No fixed damage reports in history yet.",
                false
            );
        });
    }

    body.addEventListener("click", e => {
        const b = e.target.closest("button[data-act]"); if (!b) return;
        const { act, id } = b.dataset;
        if (isOffice) {
            if (act === "cancel-report") {
                const t = Store.all().find(x => x.id === id);
                if (!t || t.status === "Fixed" || !isOfficeTicket(t)) return;

                const finalizeOfficeCancel = reason => {
                    let restoredInfo = null;
                    mutateRoomAssets(raw => {
                        const before = Number(t.deductedQty) || 0;
                        const copy = { ...t };
                        const res = restoreTicketDeduction(raw, copy);
                        if (res.restored > 0 && before > 0) {
                            restoredInfo = { restored: res.restored, asset: res.asset };
                            return true;
                        }
                        return false;
                    });
                    if (restoredInfo && restoredInfo.asset) {
                        const assetLabel = getRoomAssetName(restoredInfo.asset) || restoredInfo.asset.id;
                        Log.add({
                            kind: "room_asset",
                            ref: restoredInfo.asset.id,
                            text: `${restoredInfo.asset.id} (${assetLabel}) - Restored ${restoredInfo.restored} ${restoredInfo.asset.unit || "pcs"} after cancelling ${id}`
                        }, "admin_office");
                    }
                    (t.photos || []).forEach(p => {
                        revokePhotoUrl(p);
                        PhotoDB.remove(p).catch(() => { });
                    });
                    const note = reason
                        ? `Cancelled accidental report: ${reason}`
                        : "Cancelled accidental report";
                    Store.remove(id, note);
                    toast(`${id} cancelled`);
                    render();
                    window.dispatchEvent(new Event("storage"));
                };

                if ($("cancelReportModal") && typeof openCancelReportModal === "function") {
                    openCancelReportModal({
                        ticket: t,
                        actorLabel: `Logged by ${t.reporter || "Admin Office"}`,
                        onConfirm: finalizeOfficeCancel
                    });
                } else {
                    openConfirmDelete({
                        title: `Cancel report ${id}?`,
                        item: `${id} - ${t.title || t.article || id}`,
                        desc: "This removes an open report logged in error and records the cancellation in the activity log.",
                        btnText: "Cancel report",
                        onConfirm: () => finalizeOfficeCancel("")
                    });
                }
            }
            return;
        }
        if (act === "assign") { openAssign(id); return; }
        if (act === "schedule") { openSchedule(id); return; }
        if (act === "delete") {
            const targetTicket = Store.all().find(x => x.id === id);
            openConfirmDelete({
                title: `Archive report ${id}?`,
                item: `${id}`,
                desc: "You can restore it anytime from the History tab.",
                btnText: "Archive report",
                onConfirm: () => {
                    let affectedId = targetTicket?.affectedAssetId || null;
                    let nextDeducted = Number(targetTicket?.deductedQty) || 0;
                    if (targetTicket && !isResolvedStatus(targetTicket.status)) {
                        mutateRoomAssets(raw => {
                            const copy = { ...targetTicket };
                            const res = restoreTicketDeduction(raw, copy);
                            if (res.restored > 0 && res.asset) {
                                affectedId = copy.affectedAssetId || res.asset.id;
                                nextDeducted = Number(copy.deductedQty) || 0;
                                const assetLabel = getRoomAssetName(res.asset) || res.asset.id;
                                Log.add({
                                    kind: "room_asset",
                                    ref: res.asset.id,
                                    text: `${res.asset.id} (${assetLabel}) - Restored ${res.restored} ${res.asset.unit || "pcs"} when archiving ${id}`
                                }, "admin_office");
                                return true;
                            }
                            return false;
                        });
                    }
                    Store.patch(id, {
                        archived: true,
                        archivedAt: Date.now(),
                        affectedAssetId: affectedId,
                        deductedQty: nextDeducted
                    }, "Archived");
                    toast(`${id} archived`);
                    render();
                    window.dispatchEvent(new Event("storage"));
                }
            });
            return;
        }
        Store.setStatus(id, act);
        toast(act === "Fixed" ? `${id} marked as fixed and moved to History` : `${id} marked as ${act.toLowerCase()}`);
        render();
    });
    [fStatus, fUrg].forEach(el => el.addEventListener("change", render));
    search.addEventListener("input", render);
    if (fixedSearch) fixedSearch.addEventListener("input", render);
    window.addEventListener("storage", render);
    window.renderTickets = render;

    initReportForm(render);
    render();
}

/* ---------- Admin: personnel, assign, cleaning, assets, reports ---------- */
function downloadCSV(name, head, rows) {
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\ufeff" + [head, ...rows].map(r => r.map(q).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${name}-${today()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function renderChips() {
    const chipsEl = $("aChips");
    if (!chipsEl) return;

    const names = Staff.all();
    chipsEl.innerHTML = names.map(n => {
        const label = String(n ?? "");
        return `<span class="badge text-bg-light border fw-normal"><button type="button" class="btn btn-link p-0 text-decoration-none text-dark" data-pick="${esc(label)}">${esc(label)}</button> <button type="button" class="btn btn-link p-0 text-danger text-decoration-none" data-del="${esc(label)}" aria-label="Remove ${esc(label)}">&times;</button></span>`;
    }).join("") || '<span class="text-secondary small">None yet. Personnel saved on your account appear here.</span>';
}

/* ---------- Repair scheduling ---------- */
const fmtTime12 = hhmm => hhmm ? new Date("2000-01-01T" + hhmm).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }) : "";
const repairText = t => t && t.repairDate ? fmtD(t.repairDate) + (t.repairTime ? " at " + fmtTime12(t.repairTime) : "") : "";
function repairChip(t) {
    if (!t.repairDate) return '<div class="text-secondary mt-1">Repair not scheduled</div>';
    const open = t.status !== "Fixed";
    const flag = !open ? "" : t.repairDate < today() ? ' <span class="badge text-bg-danger">Overdue</span>'
        : t.repairDate === today() ? ' <span class="badge text-bg-warning">Today</span>' : "";
    return `<div class="mt-1 fw-semibold">Repair: ${esc(repairText(t))}${flag}</div>${t.repairNote ? `<div class="text-secondary">${esc(t.repairNote)}</div>` : ""}`;
}
function openSchedule(id) {
    const t = Tickets.all().find(x => x.id === id);
    if (!t || !$("sId")) return;
    $("sId").value = t.id;
    $("sTitle").textContent = `${t.id} - ${String(t.title || t.article || recordLabelOf(t))}`;
    $("sDate").min = today();
    $("sDate").value = t.repairDate || "";
    $("sTime").value = t.repairTime || "";
    $("sNote").value = t.repairNote || "";
    $("sClear").classList.toggle("d-none", !t.repairDate);
    $("scheduleModalT").textContent = t.repairDate ? "Reschedule repair" : "Schedule repair";
    const modalEl = $("scheduleModal");
    if (modalEl && window.bootstrap?.Modal) bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function openAssign(id) {
    const t = Tickets.all().find(x => x.id === id);
    const idInput = $("aId");
    const nameInput = $("aName");
    const titleEl = $("aTitle");
    if (!t || !idInput || !nameInput) return;

    idInput.value = t.id;
    if (titleEl) {
        titleEl.textContent = `${t.id} - ${String(t.title || t.article || recordLabelOf(t))}`;
    }
    nameInput.value = String(t.assignee || "");

    const datalistEl = $("aList");
    if (datalistEl) {
        const suggestions = [...new Set([
            ...Staff.all(),
            ...Tickets.all().map(x => x.assignee).filter(Boolean)
        ])];
        datalistEl.innerHTML = suggestions.map(n => `<option value="${esc(n)}">`).join("");
    }

    renderChips();

    const modalEl = $("assignModal");
    if (modalEl && window.bootstrap?.Modal) {
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
}
const tally = (list, f) => (Array.isArray(list) ? list : []).reduce((o, x) => {
    const k = String(f(x) ?? "Uncategorized");
    o[k] = (o[k] || 0) + 1;
    return o;
}, {});

const bars = obj => {
    const entries = Object.entries(obj || {});
    if (!entries.length) return '<p class="text-secondary small mb-0">No data yet.</p>';
    const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
    return entries.map(([k, v]) => {
        const count = Number(v) || 0;
        const pct = Math.max(0, Math.min(100, (count / max) * 100));
        return `<div class="bar-row"><span>${esc(k)}</span><div class="bar"><i style="width:${pct}%"></i></div><b>${count}</b></div>`;
    }).join("");
};

const tbl = (h, rows) => (Array.isArray(rows) && rows.length)
    ? `<div class="table-responsive"><table class="table table-sm"><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : '<p class="text-secondary small">Nothing recorded yet.</p>';

let pendingConfirmAction = null;

function openConfirmDelete({ title, item, desc, btnText, onConfirm }) {
    const modalEl = $("confirmDelModal");
    if (!modalEl || !window.bootstrap?.Modal) {
        if (typeof onConfirm === "function") onConfirm();
        return;
    }
    if ($("cfmDelT")) $("cfmDelT").textContent = title || "Confirm action";
    if ($("cfmDelItem")) $("cfmDelItem").textContent = item || "";
    if ($("cfmDelDesc")) $("cfmDelDesc").textContent = desc || "";
    if ($("cfmDelBtn")) $("cfmDelBtn").textContent = btnText || "Delete";
    pendingConfirmAction = typeof onConfirm === "function" ? onConfirm : null;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

let pendingCancelReport = null;

function initCancelReportModal() {
    const modalEl = $("cancelReportModal");
    const form = $("cancelReportForm");
    const preset = $("cancelRepPreset");
    const reasonInput = $("cancelRepReason");
    if (!modalEl || !form) return;

    if (preset && reasonInput && !preset.dataset.bound) {
        preset.dataset.bound = "1";
        preset.addEventListener("change", () => {
            if (preset.value) reasonInput.value = preset.value;
        });
    }

    if (!form.dataset.bound) {
        form.dataset.bound = "1";
        form.addEventListener("submit", e => {
            e.preventDefault();
            const fn = pendingCancelReport;
            const reason = reasonInput ? reasonInput.value.trim() : "";
            pendingCancelReport = null;
            if (window.bootstrap?.Modal) {
                bootstrap.Modal.getOrCreateInstance(modalEl).hide();
            }
            if (typeof fn === "function") fn(reason);
        });
    }
}

function openCancelReportModal({ ticket, actorLabel, onConfirm }) {
    const modalEl = $("cancelReportModal");
    if (!modalEl || !ticket || !window.bootstrap?.Modal) {
        if (typeof onConfirm === "function") onConfirm("");
        return;
    }
    const label = ticket.title || ticket.article || recordLabelOf(ticket) || ticket.id;
    const place = ticket.location || roomLabelOf(ticket) || [ticket.building, ticket.room].filter(Boolean).join(" - ");

    if ($("cancelRepId")) $("cancelRepId").value = ticket.id;
    if ($("cancelRepT")) $("cancelRepT").textContent = `Cancel report ${ticket.id}?`;
    if ($("cancelRepItem")) $("cancelRepItem").textContent = `${ticket.id} - ${label}`;
    if ($("cancelRepMeta")) {
        $("cancelRepMeta").textContent = `${place}${actorLabel ? ` · ${actorLabel}` : ""}`;
    }
    if ($("cancelRepPreset")) $("cancelRepPreset").value = "";
    if ($("cancelRepReason")) $("cancelRepReason").value = "";
    pendingCancelReport = typeof onConfirm === "function" ? onConfirm : null;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function initAdminExtras() {
    const modal = id => (window.bootstrap?.Modal ? bootstrap.Modal.getOrCreateInstance(id) : null);
    const refreshTickets = () => {
        if (typeof window.renderTickets === "function") window.renderTickets();
    };

    if ($("cfmDelBtn")) {
        $("cfmDelBtn").addEventListener("click", () => {
            const fn = pendingConfirmAction;
            pendingConfirmAction = null;
            const m = modal("#confirmDelModal");
            if (m) m.hide();
            if (typeof fn === "function") fn();
        });
    }

    let personnelEdit = null;
    function renderPersonnel() {
        const rowsEl = $("personnelRows");
        if (!rowsEl) return;
        const q = ($("pSearch") ? $("pSearch").value : "").trim().toLowerCase();
        const list = Personnel.all().filter(p => {
            if (!q) return true;
            const hay = `${p.id || ""} ${p.name || ""} ${p.role || ""} ${p.status || ""}`.toLowerCase();
            return hay.includes(q);
        });

        rowsEl.innerHTML = list.length ? list.map(p => {
            const status = p.status || "Present";
            const badgeCls = status === "Present" ? "text-bg-success" : "text-bg-secondary";
            return `<tr>
          <td><div class="fw-semibold">${esc(p.name)}</div><div class="small text-secondary">${esc(p.id)}</div></td>
          <td class="small">${esc(p.role || "Maintenance Staff")}</td>
          <td><span class="badge ${badgeCls}">${esc(status)}</span></td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-pact="edit" data-id="${esc(p.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-pact="del" data-id="${esc(p.id)}">Remove</button>
          </td>
        </tr>`;
        }).join("")
            : `<tr><td colspan="4" class="empty">No personnel found. Use "+ Add personnel" to add one.</td></tr>`;

        if (typeof renderChips === "function") renderChips();
        if (typeof populateAssigneeSelect === "function") populateAssigneeSelect();
    }

    if ($("pSearch")) {
        $("pSearch").addEventListener("input", renderPersonnel);
    }

    if ($("personnelRows")) {
        $("personnelRows").addEventListener("click", e => {
            const b = e.target.closest("button[data-pact]");
            if (!b) return;
            const { pact, id } = b.dataset;
            const p = Personnel.all().find(x => x.id === id);
            if (!p) return;

            if (pact === "edit") {
                personnelEdit = p;
                const m = modal("#personnelModal");
                if (m) m.show();
                return;
            }

            if (pact === "del") {
                openConfirmDelete({
                    title: "Remove personnel?",
                    item: p.name,
                    desc: "This removes them from your saved personnel list.",
                    btnText: "Remove",
                    onConfirm: () => {
                        Personnel.remove(id);
                        toast(`${p.name} removed`);
                        if (typeof renderAll === "function") renderAll();
                        else renderPersonnel();
                    }
                });
            }
        });
    }

    if ($("personnelModal")) {
        $("personnelModal").addEventListener("show.bs.modal", () => {
            const f = $("personnelForm");
            const p = personnelEdit;
            personnelEdit = null;
            if (!f) return;
            f.reset();
            f.classList.remove("was-validated");
            if ($("pId")) $("pId").value = p ? p.id : "";
            if ($("personnelModalT")) $("personnelModalT").textContent = p ? "Edit personnel" : "Add personnel";
            if ($("personnelSave")) $("personnelSave").textContent = p ? "Save changes" : "Save personnel";
            if (p) {
                if ($("pName")) $("pName").value = p.name || "";
                if ($("pRole")) $("pRole").value = p.role || "";
                if ($("pStatus")) $("pStatus").value = p.status || "Present";
            }
        });
    }

    if ($("personnelForm")) {
        $("personnelForm").addEventListener("submit", e => {
            e.preventDefault();
            const f = e.target;
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const id = $("pId") ? $("pId").value : "";
            const payload = {
                name: String(d.name || "").trim(),
                role: String(d.role || "").trim() || "Maintenance Staff",
                status: d.status || "Present"
            };

            if (id) {
                Personnel.update(id, payload);
                toast(`${payload.name} updated`);
            } else {
                Personnel.add(payload);
                toast(`${payload.name} added to personnel`);
            }

            const m = modal("#personnelModal");
            if (m) m.hide();
            if (typeof renderAll === "function") renderAll();
            else renderPersonnel();
        });
    }

    if ($("aChips")) {
        $("aChips").addEventListener("click", e => {
            const p = e.target.closest("[data-pick]"), x = e.target.closest("[data-del]");
            if (p && $("aName")) $("aName").value = p.dataset.pick;
            if (x && typeof Staff !== "undefined") {
                Staff.remove(x.dataset.del);
                if (typeof renderAll === "function") renderAll();
            }
        });
    }

    const csvBtn = (paneId, fn) => {
        const panel = document.querySelector(`#${paneId} section.panel, #${paneId} .ws-toolbar`);
        if (!panel) return;
        if (panel.matches("section.panel")) {
            panel.insertAdjacentHTML("afterbegin", '<div class="text-end mb-2 no-print"><button type="button" class="btn btn-outline-secondary btn-sm">Export CSV</button></div>');
            panel.firstElementChild.firstElementChild.addEventListener("click", fn);
        } else {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn btn-outline-secondary btn-sm no-print";
            btn.textContent = "Export CSV";
            btn.addEventListener("click", fn);
            panel.appendChild(btn);
        }
    };

    csvBtn("tabTickets", () => downloadCSV(
        "tickets",
        ["Ticket", "Damage", "Building", "Room / spot", "Type", "Urgency", "Status", "Reported by", "Role", "ID no.", "Assigned to", "Repair schedule", "Related asset", "Reported", "Fixed", "Archived", "Details"],
        Tickets.all().map(t => [
            t.id,
            t.title || t.article || recordLabelOf(t),
            t.building || "",
            t.location || roomLabelOf(t) || "",
            t.category || "",
            t.urgency || "",
            t.status || "",
            t.onBehalf || t.reporter || "",
            t.role || "",
            t.idNo || t.studentNo || "",
            t.assignee || "",
            repairText(t),
            t.assetId || t.affectedAssetId || "",
            fmtT(t.createdAt),
            t.fixedAt ? fmtT(t.fixedAt) : "",
            t.archived ? "Yes" : "",
            t.description || ""
        ])
    ));

    csvBtn("tabClean", () => downloadCSV(
        "facility-cleaning",
        ["Facility ID", "Building", "Area", "Area type", "Status today", "Cleaned today at", "Total cleaned", "Last cleaned", "Notes"],
        Cleanings.all().map(c => {
            const log = logOf(c), d = doneToday(c), last = log.slice(-1)[0];
            return [
                c.id,
                c.building || "",
                c.area || "",
                c.areaType || "",
                d ? "Cleaned" : "For Cleaning",
                d ? clock(d.ts) : "",
                log.length,
                last ? last.date : "",
                c.notes || ""
            ];
        })
    ));

    if (isAdminOffice() && $("tabAssets") && typeof roomStore === "function") {
        csvBtn("tabAssets", () => downloadCSV(
            "room-assets",
            [
                "ID",
                "Article / Item",
                "Description",
                "Old Property No.",
                "New Property No. Assigned",
                "Unit of Measurement",
                "Qty per Physical Count",
                "Condition",
                "Serial Number",
                "Remarks",
                "Location",
                "Type of Asset",
                "Archived"
            ],
            roomStore().all().map(raw => {
                const a = normalizeRoomAsset(raw);
                return [
                    a.id,
                    a.article || a.name || "",
                    a.description || "",
                    a.oldPropNo || "",
                    a.newPropNo || "",
                    a.unit || "pcs",
                    a.available ?? a.qty ?? 0,
                    a.condition || "Serviceable",
                    a.serialNo || "",
                    a.remarks || "",
                    a.location || roomLabelOf(a) || "",
                    a.assetType || a.category || "Other",
                    a.archived ? "Yes" : ""
                ];
            })
        ));
    }

    const invPaneId = isSupplyPage() ? "tabSupplies" : ($("tabInventory") ? "tabInventory" : "tabAssets");
    csvBtn(invPaneId, () => {
        const store = invStore();
        downloadCSV(
            isSupplyPage() ? "supplies" : "inventory",
            ["ID", isSupplyPage() ? "Supply" : "Item", "ID no.", "Category", "Quantity", "Unit", "Location", "Archived"],
            store.all().map(a => [
                a.id,
                a.name || a.article || "",
                a.tag || "",
                a.category || "",
                a.qty ?? "",
                a.unit || "",
                a.location || "",
                a.archived ? "Yes" : ""
            ])
        );
    });

    if ($("assignForm")) {
        $("assignForm").addEventListener("submit", e => {
            e.preventDefault();
            const id = $("aId") ? $("aId").value : "";
            const name = $("aName") ? $("aName").value.trim() : "";
            const t = Tickets.all().find(x => x.id === id);
            if (!t || !name) return;
            Tickets.patch(
                id,
                { assignee: name, status: t.status === "Pending" ? "In progress" : t.status },
                "Assigned to " + name + (t.status === "Pending" ? " (work started)" : "")
            );
            const m = modal("#assignModal");
            if (m) m.hide();
            toast(`${id} assigned to ${name}`);
            refreshTickets();
            renderPersonnel();
        });
    }

    if ($("scheduleForm")) {
        $("scheduleForm").addEventListener("submit", e => {
            e.preventDefault();
            const id = $("sId").value, date = $("sDate").value, time = $("sTime").value, note = $("sNote").value.trim();
            const t = Tickets.all().find(x => x.id === id);
            if (!t || !date) return;
            if (date < today()) { toast("Pick today or a later date"); return; }
            const next = { repairDate: date, repairTime: time, repairNote: note };
            Tickets.patch(id, next, `${t.repairDate ? "Repair rescheduled to " : "Repair scheduled for "}${repairText(next)}${note ? " - " + note : ""}`);
            const m = modal("#scheduleModal"); if (m) m.hide();
            toast(`${id} repair set for ${repairText(next)}`);
            refreshTickets();
        });
    }
    if ($("sClear")) {
        $("sClear").addEventListener("click", () => {
            const id = $("sId").value;
            Tickets.patch(id, { repairDate: "", repairTime: "", repairNote: "" }, "Repair schedule cleared");
            const m = modal("#scheduleModal"); if (m) m.hide();
            toast(`${id} schedule cleared`);
            refreshTickets();
        });
    }

    /* facility cleaning: safely guarded if #cleanRows is absent */
    let cleanEdit = null, shownDay = today();
    const dayOf = ts => { const d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
    const logOf = c => c.cleanLog || (c.cleanedAt ? [{ date: dayOf(c.cleanedAt), ts: c.cleanedAt }] : []);
    const doneToday = c => logOf(c).find(x => x.date === today());
    const clock = ts => new Date(ts).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
    const fmtClock = hhmm => hhmm ? clock("2000-01-01T" + hhmm) : "";
    function renderCleanings() {
        const cleanRows = $("cleanRows");
        if (!cleanRows) return;
        shownDay = today();
        const all = Cleanings.all();
        const q = ($("cSearch") ? $("cSearch").value : "").trim().toLowerCase();
        const st = $("cStatus") ? $("cStatus").value : "";
        const ty = $("cType") ? $("cType").value : "";
        const stat = c => doneToday(c) ? "Cleaned" : "For Cleaning";
        const dueN = all.filter(c => !doneToday(c)).length;

        if ($("cCDue")) $("cCDue").textContent = dueN;
        if ($("cCDone")) $("cCDone").textContent = all.length - dueN;
        if ($("cToday")) {
            $("cToday").textContent = new Date().toLocaleDateString("en-PH", {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric"
            });
        }

        const list = all
            .filter(c => {
                if (st && stat(c) !== st) return false;
                if (ty && c.areaType !== ty) return false;
                if (!q) return true;
                const hay = `${c.id || ""} ${c.building || ""} ${c.area || ""} ${c.areaType || ""} ${c.notes || ""}`.toLowerCase();
                return hay.includes(q);
            })
            .sort((x, y) => {
                const sx = stat(x);
                const sy = stat(y);
                if (sx !== sy) return sx === "For Cleaning" ? -1 : 1;
                if (sx === "For Cleaning") return (x.time || "99").localeCompare(y.time || "99");
                const dx = doneToday(x);
                const dy = doneToday(y);
                return (dy?.ts || 0) - (dx?.ts || 0);
            });

        cleanRows.innerHTML = list.length ? list.map(c => {
            const d = doneToday(c);
            const logs = logOf(c);
            const n = logs.length;
            const last = logs.slice(-1)[0];
            const currentStat = stat(c);
            return `<tr>
          <td>${tlBtn("c", c.id)}</td>
          <td><div class="fw-semibold">${esc(c.building)} &ndash; ${esc(c.area)}</div><div class="small text-secondary">${esc(c.areaType)}${c.time ? " &bull; usually " + esc(fmtClock(c.time)) : ""}${c.notes ? " &bull; " + esc(c.notes) : ""}</div></td>
          <td>${badge(currentStat)}${d ? `<div class="small text-secondary mt-1">at ${esc(clock(d.ts))}</div>` : ""}</td>
          <td><span class="fw-semibold">${n}</span> <span class="small text-secondary">${n === 1 ? "time" : "times"}</span>${last ? `<div class="small text-secondary">Last: ${esc(fmtD(last.date))}</div>` : ""}</td>
          <td class="text-end text-nowrap">${d
                    ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-act="undo" data-id="${esc(c.id)}">Undo</button>`
                    : `<button type="button" class="btn btn-sm btn-success" data-act="done" data-id="${esc(c.id)}">Mark as cleaned</button>`}
            <button type="button" class="btn btn-sm btn-outline-secondary" data-act="edit" data-id="${esc(c.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-act="del" data-id="${esc(c.id)}">Delete</button></td></tr>`;
        }).join("")
            : `<tr><td colspan="5" class="empty">${all.length ? "No facilities match." : 'No facilities yet. Use "+ Add facility" to list one.'}</td></tr>`;
    }

    if ($("cleanRows")) {
        $("cleanRows").addEventListener("click", e => {
            const b = e.target.closest("button[data-act]");
            if (!b) return;
            const { act, id } = b.dataset;
            const c = Cleanings.all().find(x => x.id === id);
            if (!c) return;

            if (act === "done") {
                const log = logOf(c).concat({ date: today(), ts: Date.now() });
                Cleanings.patch(id, { cleanLog: log, cleanedAt: Date.now() }, `Marked as cleaned (total ${log.length})`);
                toast(`${c.area} marked as cleaned`);
            } else if (act === "undo") {
                const log = logOf(c).filter(x => x.date !== today());
                const last = log.slice(-1)[0];
                Cleanings.patch(id, { cleanLog: log, cleanedAt: last ? last.ts : null }, "Today's cleaning undone");
                toast(`${c.area} is back to For Cleaning`);
            } else if (act === "edit") {
                cleanEdit = c;
                const m = modal("#cleanModal");
                if (m) m.show();
                return;
            } else if (act === "del") {
                openConfirmDelete({
                    title: "Delete facility?",
                    item: `${c.building} - ${c.area}`,
                    desc: "Its cleaning totals will be lost.",
                    btnText: "Delete facility",
                    onConfirm: () => {
                        Cleanings.remove(id, "Deleted");
                        toast(`${c.area} removed from the list`);
                        if (typeof renderAll === "function") renderAll();
                        else renderCleanings();
                    }
                });
                return;
            }

            if (typeof renderAll === "function") renderAll();
            else renderCleanings();
        });
    }

    if ($("cleanModal")) {
        $("cleanModal").addEventListener("show.bs.modal", () => {
            const f = $("cleanForm");
            const c = cleanEdit;
            cleanEdit = null;
            if (!f) return;
            f.reset();
            f.classList.remove("was-validated");
            if ($("cleanId")) $("cleanId").value = c ? c.id : "";
            if ($("cleanModalT")) $("cleanModalT").textContent = c ? "Edit facility" : "Add facility";
            if ($("cleanSave")) $("cleanSave").textContent = c ? "Save changes" : "Save facility";
            if (c) {
                if ($("cBuilding")) $("cBuilding").value = c.building || "";
                if ($("cArea")) $("cArea").value = c.area || "";
                if ($("cAreaType")) $("cAreaType").value = c.areaType || "";
                if ($("cWhen")) $("cWhen").value = c.time || "";
                if ($("cNotes")) $("cNotes").value = c.notes || "";
            }
        });
    }

    if ($("cleanForm")) {
        $("cleanForm").addEventListener("submit", e => {
            e.preventDefault();
            const f = e.target;
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const id = $("cleanId") ? $("cleanId").value : "";
            const data = {
                building: String(d.building || "").trim(),
                area: String(d.area || "").trim(),
                areaType: d.areaType || "",
                time: d.time || "",
                notes: String(d.notes || "").trim()
            };
            if (id) {
                Cleanings.patch(id, data, "Facility details updated");
                toast(`${data.area} updated`);
            } else {
                Cleanings.add({ ...data, cleanLog: [], cleanedAt: null }, "Added to the cleaning list");
                toast(`${data.area} added to the list`);
            }
            const m = modal("#cleanModal");
            if (m) m.hide();
            if (typeof renderAll === "function") renderAll();
            else renderCleanings();
        });
    }

    setInterval(() => {
        if ($("cleanRows") && today() !== shownDay) {
            if (typeof renderAll === "function") renderAll();
            else renderCleanings();
        }
    }, 60000);

    /* room assets (admin_office #tabAssets) + inventory/supplies (#tabInventory) */
    let assetView = "active", invView = "active", delId = null, delKind = "inv", pendingEdit = null, pendingInvEdit = null;
    let editingRoomKey = null, editingRoomInitialIds = [], monitoringRoomKey = null;
    window.openRoomAssetEditor = rkey => {
        editingRoomKey = rkey || null;
        const m = modal("#assetModal");
        if (m) m.show();
    };

    const buildingOf = a => {
        if (!a || typeof a !== "object") return "";
        const bld = String(a.building || "").trim();
        if (bld) return bld;
        const loc = String(a.location || "").trim();
        const lower = loc.toLowerCase();
        if (lower.includes("new building")) return "New Building";
        if (lower.includes("main building")) return "Main Building";
        if (lower.includes("cultural building")) return "Cultural Building";
        return loc.includes(" - ") ? loc.split(" - ")[0].trim() : "";
    };

    const roomKeyOf = a => String(roomLabelOf(a) || "").trim().toLowerCase();

    const assetsInRoom = (key, arch = false) => {
        const needle = String(key || "").trim().toLowerCase();
        if (!needle) return [];
        return roomStore().all().filter(a => !!a.archived === !!arch && roomKeyOf(a) === needle);
    };

    let monitoringRoomArch = false;

    function closeRoomMonitorView() {
        monitoringRoomKey = null;
        monitoringRoomArch = false;
        if ($("rmMonitorSearch")) $("rmMonitorSearch").value = "";
        if ($("rmMonitorCondFilter")) $("rmMonitorCondFilter").value = "";
        if ($("roomMonitorPanel")) $("roomMonitorPanel").classList.add("d-none");
        if ($("roomOverviewPanel")) $("roomOverviewPanel").classList.remove("d-none");
    }

    function refreshRoomMonitorIfOpen() {
        const panel = $("roomMonitorPanel");
        if (!monitoringRoomKey || !panel || panel.classList.contains("d-none")) return;
        const remaining = assetsInRoom(monitoringRoomKey, monitoringRoomArch);
        if (!remaining.length) {
            closeRoomMonitorView();
            return;
        }
        openRoomMonitor(monitoringRoomKey, monitoringRoomArch);
    }

    function openRoomMonitor(key, arch = false) {
        const allInRoom = assetsInRoom(key, arch)
            .sort((x, y) => getRoomAssetName(x).localeCompare(getRoomAssetName(y)));
        const tbody = $("roomMonitorRows");
        const panel = $("roomMonitorPanel");
        const overview = $("roomOverviewPanel");
        if (!allInRoom.length || !tbody || !panel) return;

        monitoringRoomKey = key;
        monitoringRoomArch = !!arch;
        const normalizedRoom = allInRoom.map(normalizeRoomAsset);
        const sample = normalizedRoom[0];
        const title = roomLabelOf(sample);
        const totalQty = normalizedRoom.reduce((sum, x) => sum + (Number(x.available) || 0), 0);
        const totalBroken = normalizedRoom.reduce((sum, x) => sum + (Number(x.broken) || 0), 0);

        if ($("roomMonitorTitle")) $("roomMonitorTitle").textContent = title;
        if ($("roomMonitorSub")) {
            const brokenSuffix = totalBroken > 0 ? ` · ${totalBroken} broken` : "";
            $("roomMonitorSub").textContent = `${allInRoom.length} ${allInRoom.length === 1 ? "asset" : "assets"} · ${totalQty} available${brokenSuffix}`;
        }
        if ($("roomMonitorEditBtn")) $("roomMonitorEditBtn").classList.toggle("d-none", arch);
        if ($("roomMonitorAddBtn")) $("roomMonitorAddBtn").classList.toggle("d-none", arch);
        if ($("roomMonitorScanBtn")) {
            $("roomMonitorScanBtn").classList.toggle("d-none", arch);
            $("roomMonitorScanBtn").dataset.qrRoomKey = key;
        }
        if ($("roomMonitorArchiveBtn")) {
            $("roomMonitorArchiveBtn").classList.toggle("d-none", arch);
            $("roomMonitorArchiveBtn").dataset.rkey = key;
        }

        const q = ($("rmMonitorSearch") ? $("rmMonitorSearch").value : "").trim().toLowerCase();
        const condFilter = ($("rmMonitorCondFilter") ? $("rmMonitorCondFilter").value : "").trim().toLowerCase();
        const filtered = normalizedRoom.filter(a => {
            const condVal = String(a.condition || "").trim().toLowerCase();
            if (condFilter && condVal !== condFilter) return false;
            if (!q) return true;
            const hay = [
                a.id,
                a.tag,
                a.article,
                a.name,
                a.description,
                a.oldPropNo,
                a.newPropNo,
                a.unit,
                a.qty,
                a.condition,
                a.serialNo,
                a.remarks,
                a.location,
                a.assetType,
                a.category
            ].filter(Boolean).join(" ").toLowerCase();
            return hay.includes(q);
        });

        tbody.innerHTML = filtered.length ? filtered.map(a => {
            const qNum = Number(a.available) || 0;
            const brokenNum = Number(a.broken) || 0;
            const unitTxt = a.unit || "pcs";
            const articleTxt = a.article || a.name || "-";
            const descTxt = a.description || "-";
            const oldPropTxt = a.oldPropNo || "-";
            const newPropTxt = a.newPropNo || "To be filled up";
            const condTxt = a.condition || (brokenNum > 0 && qNum === 0 ? "Unserviceable" : "Serviceable");
            const serialTxt = a.serialNo || "-";
            const remarksTxt = a.remarks || "-";
            const locTxt = a.location || roomLabelOf(a) || "-";
            const typeTxt = a.assetType || a.category || "Other";

            const condBadgeCls = condTxt.toLowerCase() === "unserviceable"
                ? "text-bg-danger"
                : "text-bg-success";

            const actionCell = arch
                ? `<button type="button" class="btn btn-sm btn-success" data-rmact="restore-one" data-id="${esc(a.id)}">Restore</button>
               <button type="button" class="btn btn-sm btn-outline-danger" data-rmact="purge-one" data-id="${esc(a.id)}">Delete</button>`
                : `${qNum > 1 ? `<button type="button" class="btn btn-sm btn-outline-warning" data-rmact="archive-one-unit" data-id="${esc(a.id)}" title="Archive 1 ${esc(unitTxt)}">-1 ${esc(unitTxt)}</button>` : ""}
               <button type="button" class="btn btn-sm btn-outline-danger" data-rmact="del-one" data-id="${esc(a.id)}">Remove</button>`;

            return `<tr>
          <td class="fw-semibold">
            <div>${esc(articleTxt)}</div>
            <div class="small text-secondary">${esc(a.tag || a.id)}</div>
          </td>
          <td class="small">${esc(descTxt)}</td>
          <td class="small text-nowrap">${esc(oldPropTxt)}</td>
          <td class="small text-nowrap">${esc(newPropTxt)}</td>
          <td class="small text-nowrap">${esc(unitTxt)}</td>
          <td class="fw-semibold text-nowrap">${qNum} <span class="small text-secondary fw-normal">${esc(unitTxt)}</span></td>
          <td class="text-nowrap"><span class="badge ${condBadgeCls}">${esc(condTxt)}</span></td>
          <td class="small text-nowrap">${esc(serialTxt)}</td>
          <td class="small">${esc(remarksTxt)}</td>
          <td class="small">${esc(locTxt)}</td>
          <td class="small text-nowrap">${esc(typeTxt)}</td>
          <td class="col-broken fw-semibold text-danger text-nowrap" data-broken="${brokenNum}">${brokenNum} <span class="small text-secondary fw-normal">${esc(unitTxt)}</span></td>
          <td class="text-end text-nowrap">${actionCell}</td>
        </tr>`;
        }).join("")
            : `<tr><td colspan="13" class="empty">No assets in this room match your search.</td></tr>`;

        syncBrokenColumnVisibility(tbody.closest("table"));

        if (overview) overview.classList.add("d-none");
        panel.classList.remove("d-none");
    }

    window.getActiveMonitoredRoom = () => {
        if (!monitoringRoomKey) return null;
        const items = assetsInRoom(monitoringRoomKey, false);
        if (!items.length) return null;
        return {
            key: monitoringRoomKey,
            building: buildingOf(items[0]) || "",
            room: (items[0].room || items[0].location || "").trim(),
            label: roomLabelOf(items[0])
        };
    };

    if ($("roomMonitorBackBtn")) {
        $("roomMonitorBackBtn").addEventListener("click", closeRoomMonitorView);
    }

    if ($("rmMonitorSearch")) {
        $("rmMonitorSearch").addEventListener("input", () => {
            if (monitoringRoomKey) openRoomMonitor(monitoringRoomKey, monitoringRoomArch);
        });
    }

    if ($("rmMonitorCondFilter")) {
        $("rmMonitorCondFilter").addEventListener("change", () => {
            if (monitoringRoomKey) openRoomMonitor(monitoringRoomKey, monitoringRoomArch);
        });
    }

    if ($("roomMonitorAddBtn")) {
        $("roomMonitorAddBtn").addEventListener("click", () => {
            const activeRoom = window.getActiveMonitoredRoom ? window.getActiveMonitoredRoom() : null;
            editingRoomKey = null;
            const m = modal("#assetModal");
            if (m) m.show();
            if (activeRoom) {
                setTimeout(() => {
                    if ($("rmBuilding")) $("rmBuilding").value = activeRoom.building;
                    if ($("rmName")) $("rmName").value = activeRoom.room;
                    if ($("rmDefaultLoc")) $("rmDefaultLoc").value = activeRoom.label;
                }, 0);
            }
        });
    }

    if ($("roomMonitorArchiveBtn")) {
        $("roomMonitorArchiveBtn").addEventListener("click", () => {
            const rkey = $("roomMonitorArchiveBtn").dataset.rkey || monitoringRoomKey;
            if (!rkey) return;
            const items = assetsInRoom(rkey, false);
            if (!items.length) return;
            const roomTitle = roomLabelOf(items[0]);
            openConfirmDelete({
                title: `Archive ${roomTitle} assets?`,
                item: `${roomTitle} (${items.length} ${items.length === 1 ? "asset" : "assets"})`,
                desc: "All assets in this room will be moved to the archive and can be restored anytime.",
                btnText: "Move to archive",
                onConfirm: () => {
                    items.forEach(a => roomStore().patch(a.id, { archived: true, archivedAt: Date.now() }, "Moved to archive"));
                    toast(`${roomTitle} moved to archive`);
                    renderAll();
                    closeRoomMonitorView();
                }
            });
        });
    }

    if ($("roomMonitorEditBtn")) {
        $("roomMonitorEditBtn").addEventListener("click", () => {
            const rkey = monitoringRoomKey;
            if (!rkey) return;
            editingRoomKey = rkey;
            const m = modal("#assetModal");
            if (m) m.show();
        });
    }

    if ($("roomMonitorRows")) {
        $("roomMonitorRows").addEventListener("click", e => {
            const b = e.target.closest("button[data-rmact]");
            if (!b) return;
            const { rmact, id } = b.dataset;
            const a = roomItemOf(id);
            if (!a) return;
            const norm = normalizeRoomAsset(a);
            const itemTitle = getRoomAssetName(norm) || norm.id;
            const unitTxt = norm.unit || "pcs";
            const locTxt = norm.location || roomLabelOf(norm);

            if (rmact === "archive-one-unit") {
                const curQty = Number(norm.available) || 0;
                if (curQty <= 1) return;
                roomStore().patch(
                    id,
                    { qty: curQty - 1, available: curQty - 1, working: curQty - 1 },
                    `Archived 1 ${unitTxt} of ${itemTitle} in ${locTxt} (${curQty - 1} remaining)`
                );
                roomStore().add({
                    article: itemTitle,
                    name: itemTitle,
                    description: norm.description || "",
                    tag: nextTagIn(roomStore(), "RM"),
                    assetType: norm.assetType || "Furniture",
                    category: norm.assetType || "Furniture",
                    oldPropNo: norm.oldPropNo || "",
                    newPropNo: norm.newPropNo || "",
                    serialNo: norm.serialNo || "",
                    remarks: norm.remarks || "",
                    qty: 1,
                    available: 1,
                    broken: 0,
                    unit: unitTxt,
                    building: norm.building || buildingOf(norm) || "",
                    room: norm.room || norm.location || "",
                    location: locTxt,
                    condition: norm.condition || "Serviceable",
                    archived: true,
                    archivedAt: Date.now()
                }, `1 ${unitTxt} of ${itemTitle} from ${locTxt} moved to archive`);
                toast(`Archived 1 ${unitTxt} of ${itemTitle}`);
                renderAll();
                refreshRoomMonitorIfOpen();
            } else if (rmact === "del-one") {
                openDelete(norm, "room", false);
            } else if (rmact === "restore-one") {
                roomStore().patch(id, { archived: false, archivedAt: null }, "Restored from archive");
                toast(`${itemTitle} restored`);
                renderAll();
                refreshRoomMonitorIfOpen();
            } else if (rmact === "purge-one") {
                openDelete(norm, "room", true);
            }
        });
    }

    function renderCleaningSupplies() {
        const rowsEl = $("assetRows");
        if (!rowsEl) return;

        const store = invStore();
        const all = store.all();
        const q = ($("sSearch") ? $("sSearch").value : "").trim().toLowerCase();
        const supCat = ($("supplyCatFilter") ? $("supplyCatFilter").value : "").trim().toLowerCase();
        const arch = assetView === "archived";

        if ($("cntActive")) $("cntActive").textContent = all.filter(a => !a.archived).length;
        if ($("cntArch")) $("cntArch").textContent = all.filter(a => a.archived).length;
        if ($("assetHead")) {
            $("assetHead").innerHTML = arch
                ? `<tr><th>ID no.</th><th>Supply</th><th>Quantity</th><th>Location</th><th>Archived on</th><th class="text-end">Actions</th></tr>`
                : `<tr><th>ID no.</th><th>Supply</th><th>Quantity</th><th>Location</th><th>Updated</th><th class="text-end">Actions</th></tr>`;
        }

        const list = all.filter(a =>
            !!a.archived === arch &&
            (!supCat || String(a.category || "").toLowerCase() === supCat) &&
            (!q || ((a.id || "") + " " + (a.tag || "") + " " + (a.name || "") + " " + (a.location || "FAMO Storage") + " " + (a.category || "")).toLowerCase().includes(q))
        );

        const btns = a => arch
            ? `<button type="button" class="btn btn-sm btn-success" data-act="restore" data-id="${esc(a.id)}">Restore</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="purge" data-id="${esc(a.id)}">Delete permanently</button>`
            : `<button type="button" class="btn btn-sm btn-outline-secondary" data-act="edit" data-id="${esc(a.id)}">Edit</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="del" data-id="${esc(a.id)}">Delete</button>`;

        rowsEl.innerHTML = list.length ? list.map(a => `<tr data-archived="${arch ? "true" : "false"}">
          <td><span class="tid">${esc(a.tag || a.id)}</span></td>
          <td><div class="fw-semibold">${esc(a.name)}</div><div class="small text-secondary">${esc(a.category || "")}</div></td>
          <td class="fw-semibold">${a.qty ?? "-"} <span class="small text-secondary fw-normal">${esc(a.unit || "")}</span></td>
          <td class="small">${esc(a.location || "FAMO Storage")}</td>
          <td class="small text-secondary">${fmt(arch ? (a.archivedAt || a.updatedAt) : a.updatedAt)}</td>
          <td class="text-end text-nowrap">${btns(a)}</td></tr>`).join("")
            : `<tr><td colspan="6" class="empty">${arch ? "Nothing in the archive." : 'No cleaning supplies yet. Use "+ Add Supply" to record one.'}</td></tr>`;
    }

    function renderRoomAssets() {
        const rowsEl = $("assetRows");
        if (!rowsEl) return;

        if (!isAdminOffice()) return;

        const all = roomStore().all().map(normalizeRoomAsset);
        const q = ($("sSearch") ? $("sSearch").value : "").trim().toLowerCase();
        const cat = ($("assetCatFilter") ? $("assetCatFilter").value : "").trim().toLowerCase();
        const bldFilter = ($("assetBuildingFilter") ? $("assetBuildingFilter").value : "").trim().toLowerCase();
        const arch = assetView === "archived";

        const activeCount = new Set(all.filter(a => !a.archived).map(roomKeyOf)).size;
        const archCount = new Set(all.filter(a => !!a.archived).map(roomKeyOf)).size;
        if ($("cntActive")) $("cntActive").textContent = activeCount;
        if ($("cntArch")) $("cntArch").textContent = archCount;

        if ($("assetHead")) {
            $("assetHead").innerHTML = arch
                ? `<tr><th>Room</th><th>Building</th><th>Summary</th><th>Archived on</th><th class="text-end">Actions</th></tr>`
                : `<tr><th>Room</th><th>Building</th><th>Summary</th><th>Updated</th><th class="text-end">Actions</th></tr>`;
        }

        const groupsMap = new Map();
        all.filter(a => !!a.archived === arch).forEach(a => {
            const k = roomKeyOf(a);
            if (!groupsMap.has(k)) {
                groupsMap.set(k, {
                    key: k,
                    roomName: (a.room || a.location || "Unassigned Room").trim(),
                    building: buildingOf(a) || "-",
                    label: roomLabelOf(a),
                    items: [],
                    latestTs: 0
                });
            }
            const g = groupsMap.get(k);
            g.items.push(a);
            const ts = Number(arch ? (a.archivedAt || a.updatedAt) : a.updatedAt) || 0;
            if (ts > g.latestTs) g.latestTs = ts;
        });

        const groups = [...groupsMap.values()]
            .filter(g => {
                const matchesCat = !cat || g.items.some(a => String(a.assetType || a.category || "").toLowerCase() === cat);
                const matchesBld = !bldFilter || g.building.toLowerCase() === bldFilter;
                const searchBlob = [
                    g.label,
                    g.building,
                    ...g.items.flatMap(a => [
                        a.id,
                        a.tag,
                        a.article,
                        a.name,
                        a.description,
                        a.oldPropNo,
                        a.newPropNo,
                        a.serialNo,
                        a.remarks,
                        a.location,
                        a.assetType,
                        a.category
                    ])
                ].filter(Boolean).join(" ").toLowerCase();
                return matchesCat && matchesBld && (!q || searchBlob.includes(q));
            })
            .sort((x, y) => x.label.localeCompare(y.label));

        const btns = g => arch
            ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-act="monitor" data-rkey="${esc(g.key)}">View assets</button> <button type="button" class="btn btn-sm btn-success" data-act="restore-room" data-rkey="${esc(g.key)}">Restore</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="purge-room" data-rkey="${esc(g.key)}">Delete permanently</button>`
            : `<button type="button" class="btn btn-sm btn-outline-primary" data-act="monitor" data-rkey="${esc(g.key)}">Monitor</button> <button type="button" class="btn btn-sm btn-outline-secondary" data-act="edit-room" data-rkey="${esc(g.key)}">Edit</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="del-room" data-rkey="${esc(g.key)}">Delete</button>`;

        rowsEl.innerHTML = groups.length ? groups.map(g => {
            const totalUnits = g.items.reduce((sum, a) => sum + (Number(a.available ?? a.qty) || 0), 0);
            const countTxt = `${g.items.length} ${g.items.length === 1 ? "asset" : "assets"} · ${totalUnits} units`;
            return `<tr data-archived="${arch ? "true" : "false"}">
              <td><button type="button" class="tid-link fw-semibold text-decoration-none" data-act="monitor" data-rkey="${esc(g.key)}">${esc(g.roomName)}</button></td>
              <td class="small">${esc(g.building)}</td>
              <td class="small text-secondary">${esc(countTxt)}</td>
              <td class="small text-secondary">${g.latestTs ? fmt(g.latestTs) : "-"}</td>
              <td class="text-end text-nowrap">${btns(g)}</td>
            </tr>`;
        }).join("")
            : `<tr><td colspan="5" class="empty">${arch ? "Nothing in the archive." : 'No rooms with assets yet. Use "+ Add Asset" to add assets to a room.'}</td></tr>`;
    }

    function renderInventoryTarget({ rowsId, headId, cntActiveId, cntArchId, searchId, catId, viewMode, emptyAddText, label }) {
        const rowsEl = $(rowsId);
        if (!rowsEl) return;
        const store = invStore();
        const headMap = {
            active: `<tr><th>ID no.</th><th>${label}</th><th>Quantity</th><th>Location</th><th>Updated</th><th class="text-end">Actions</th></tr>`,
            archived: `<tr><th>ID no.</th><th>${label}</th><th>Quantity</th><th>Location</th><th>Archived on</th><th class="text-end">Actions</th></tr>`
        };
        const all = store.all();
        const q = ($(searchId) ? $(searchId).value : "").trim().toLowerCase();
        const cat = ($(catId) ? $(catId).value : "").trim().toLowerCase();
        const supCat = ($("supplyCatFilter") ? $("supplyCatFilter").value : "").trim().toLowerCase();
        const arch = viewMode === "archived";
        const defaultLoc = isAdminOffice() ? "Admin Office" : (isSupplyPage() ? "FAMO Storage" : "");

        if ($(cntActiveId)) $(cntActiveId).textContent = all.filter(a => !a.archived).length;
        if ($(cntArchId)) $(cntArchId).textContent = all.filter(a => !!a.archived).length;
        if ($(headId)) $(headId).innerHTML = headMap[viewMode];

        const list = all.filter(a =>
            !!a.archived === arch &&
            (!cat || String(a.category || "").toLowerCase() === cat) &&
            (!supCat || String(a.category || "").toLowerCase() === supCat) &&
            (!q || ((a.id || "") + " " + (a.tag || "") + " " + (a.name || "") + " " + (a.location || defaultLoc) + " " + (a.category || "")).toLowerCase().includes(q))
        );

        const btns = a => arch
            ? `<button type="button" class="btn btn-sm btn-success" data-act="restore" data-id="${esc(a.id)}">Restore</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="purge" data-id="${esc(a.id)}">Delete permanently</button>`
            : `<button type="button" class="btn btn-sm btn-outline-secondary" data-act="edit" data-id="${esc(a.id)}">Edit</button> <button type="button" class="btn btn-sm btn-outline-danger" data-act="del" data-id="${esc(a.id)}">Delete</button>`;

        rowsEl.innerHTML = list.length ? list.map(a => `<tr data-archived="${arch ? "true" : "false"}">
      <td><span class="tid">${esc(a.tag || a.id)}</span></td>
      <td><div class="fw-semibold">${esc(a.name)}</div><div class="small text-secondary">${esc(a.category || "")}</div></td>
      <td class="fw-semibold">${a.qty ?? "-"} <span class="small text-secondary fw-normal">${esc(a.unit || "")}</span></td>
      <td class="small">${esc(a.location || defaultLoc)}</td>
      <td class="small text-secondary">${fmt(arch ? (a.archivedAt || a.updatedAt) : a.updatedAt)}</td>
      <td class="text-end text-nowrap">${btns(a)}</td></tr>`).join("")
            : `<tr><td colspan="6" class="empty">${arch ? "Nothing in the archive." : `No items yet. Use "${emptyAddText}" to record one.`}</td></tr>`;
    }

    function renderAssets() {
        if (isSupplyPage()) {
            renderCleaningSupplies();
        } else if (isAdminOffice()) {
            renderRoomAssets();
        }
        renderInventoryTarget({
            rowsId: "invRows",
            headId: "invHead",
            cntActiveId: "invCntActive",
            cntArchId: "invCntArch",
            searchId: "invSearch",
            catId: "invCatFilter",
            viewMode: invView,
            emptyAddText: "+ Add Item",
            label: "Item"
        });
    }

    if ($("assetView")) {
        $("assetView").addEventListener("click", e => {
            const b = e.target.closest("[data-av]");
            if (!b) return;
            assetView = b.dataset.av;
            $("assetView").querySelectorAll("[data-av]").forEach(x => {
                const on = x === b;
                x.classList.toggle("active", on);
                x.setAttribute("aria-pressed", on);
            });
            renderAssets();
        });
    }
    if ($("invView")) {
        $("invView").addEventListener("click", e => {
            const b = e.target.closest("[data-iv]");
            if (!b) return;
            invView = b.dataset.iv;
            $("invView").querySelectorAll("[data-iv]").forEach(x => {
                const on = x === b;
                x.classList.toggle("active", on);
                x.setAttribute("aria-pressed", on);
            });
            renderAssets();
        });
    }

    const nextTagIn = (store, prefix) => {
        const re = new RegExp(`^${prefix}-(\\d+)$`, "i");
        let maxNum = 0;
        store.all().forEach(a => {
            const m = String(a.tag || "").trim().match(re);
            if (!m) return;
            const n = parseInt(m[1], 10);
            if (!Number.isNaN(n) && n > maxNum) maxNum = n;
        });
        return `${prefix}-${String(maxNum + 1).padStart(3, "0")}`;
    };

    const makeRoomAssetRow = (item = {}, idx = 1, defaultLoc = "") => {
        const articleVal = item.article || item.name || "";
        const descVal = item.description || "";
        const typeVal = item.assetType || item.category || "Furniture";
        const oldPropVal = item.oldPropNo || "";
        const newPropVal = item.newPropNo || "";
        const serialVal = item.serialNo || "";
        const unitVal = item.unit || "pcs";
        const qtyVal = item.available ?? item.qty ?? 1;
        const condVal = item.condition || "Serviceable";
        const locVal = item.location || defaultLoc || "";
        const remarksVal = item.remarks || "";

        const div = document.createElement("div");
        div.className = "border rounded-3 p-3 bg-body-tertiary";
        div.setAttribute("data-asset-row", "");
        div.innerHTML = `
          <div class="d-flex align-items-center justify-content-between mb-3">
            <strong class="small text-uppercase">Asset #${idx}</strong>
            <button type="button" class="btn btn-sm btn-outline-danger d-none" data-remove-asset-row>Remove</button>
          </div>

          <div class="row g-3 mb-3">
            <div class="col-md-4">
              <label class="form-label">Article / Item <span class="text-danger">*</span></label>
              <input type="text" class="form-control" name="article[]" placeholder="e.g. Office Chair, Desktop PC, Aircon" value="${esc(articleVal)}" required>
              <div class="invalid-feedback">Enter the article or item.</div>
            </div>
            <div class="col-md-5">
              <label class="form-label">Description</label>
              <input type="text" class="form-control" name="description[]" placeholder="e.g. Swivel ergonomic chair, Core i5 / 8GB RAM" value="${esc(descVal)}">
            </div>
            <div class="col-md-3">
              <label class="form-label">Type of Asset <span class="text-danger">*</span></label>
              <input type="text" class="form-control" name="assetType[]" list="assetTypeList" value="${esc(typeVal)}" placeholder="e.g. Furniture, IT Equipment" required>
              <div class="invalid-feedback">Select or enter type of asset.</div>
            </div>
          </div>

          <div class="row g-3 mb-3">
            <div class="col-md-4">
              <label class="form-label">Old Property No.</label>
              <input type="text" class="form-control" name="oldPropNo[]" placeholder="e.g. PUP-STC-OLD-001" value="${esc(oldPropVal)}">
            </div>
            <div class="col-md-4">
              <label class="form-label">New Property No. Assigned</label>
              <input type="text" class="form-control" name="newPropNo[]" placeholder="To be filled up / assigned no." value="${esc(newPropVal)}">
            </div>
            <div class="col-md-4">
              <label class="form-label">Serial Number</label>
              <input type="text" class="form-control" name="serialNo[]" placeholder="e.g. SN-987654321 or N/A" value="${esc(serialVal)}">
            </div>
          </div>

          <div class="row g-3 mb-3">
            <div class="col-md-4">
              <label class="form-label">Unit of Measurement <span class="text-danger">*</span></label>
              <input type="text" class="form-control" name="unit[]" list="unitList" value="${esc(unitVal)}" placeholder="e.g. pcs, units, sets" required>
              <div class="invalid-feedback">Enter unit of measurement.</div>
            </div>
            <div class="col-md-4">
              <label class="form-label">Qty per Physical Count <span class="text-danger">*</span></label>
              <input type="number" class="form-control" name="qty[]" min="0" step="1" value="${esc(qtyVal)}" required>
              <div class="invalid-feedback">Enter quantity per physical count.</div>
            </div>
            <div class="col-md-4">
              <label class="form-label">Condition <span class="text-danger">*</span></label>
              <select class="form-select" name="condition[]" required>
                <option value="Serviceable"${condVal === "Serviceable" ? " selected" : ""}>Serviceable</option>
                <option value="Unserviceable"${condVal === "Unserviceable" ? " selected" : ""}>Unserviceable</option>
              </select>
              <div class="invalid-feedback">Select asset condition.</div>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-md-5">
              <label class="form-label">Location</label>
              <input type="text" class="form-control" name="location[]" placeholder="e.g. Main Bldg - Admin Office" value="${esc(locVal)}">
            </div>
            <div class="col-md-7">
              <label class="form-label">Remarks</label>
              <input type="text" class="form-control" name="remarks[]" placeholder="e.g. Good working order, needs repair, for disposal" value="${esc(remarksVal)}">
            </div>
          </div>`;
        return div;
    };

    const renumberRoomAssetRows = () => {
        const container = $("roomAssetRows");
        if (!container) return;
        const rows = [...container.querySelectorAll("[data-asset-row]")];
        rows.forEach((row, i) => {
            const lbl = row.querySelector("strong");
            if (lbl) lbl.textContent = `Asset #${i + 1}`;
            const rmBtn = row.querySelector("[data-remove-asset-row]");
            if (rmBtn) rmBtn.classList.toggle("d-none", rows.length === 1);
        });
    };

    const syncDefaultLocationInputs = () => {
        const defLoc = ($("rmDefaultLoc") ? $("rmDefaultLoc").value : "").trim();
        const bld = ($("rmBuilding") ? $("rmBuilding").value : "").trim();
        const rm = ($("rmName") ? $("rmName").value : "").trim();
        const computedLoc = defLoc || (bld && rm ? `${bld} - ${rm}` : (rm || bld));
        if (!$("roomAssetRows")) return;
        $("roomAssetRows").querySelectorAll("[data-asset-row]").forEach(row => {
            const locInput = row.querySelector('input[name="location[]"]');
            if (locInput && !locInput.dataset.manual && computedLoc) {
                locInput.value = computedLoc;
            }
        });
    };

    const populateRoomPresetSelect = () => {
        const sel = $("rmPresetSelect");
        if (!sel) return;
        const rooms = [...new Set(
            roomStore().all()
                .filter(a => !a.archived && (a.building || a.room || a.location))
                .map(a => JSON.stringify({
                    building: (a.building || "").trim(),
                    room: (a.room || "").trim(),
                    location: (a.location || roomLabelOf(a) || "").trim()
                }))
        )].map(s => JSON.parse(s));

        sel.innerHTML = `<option value="">-- New or custom room --</option>` +
            rooms.map(r => {
                const text = r.building && r.room ? `${r.building} - ${r.room}` : (r.room || r.building || r.location);
                return `<option value="${esc(JSON.stringify(r))}">${esc(text)}</option>`;
            }).join("");
    };

    if ($("rmPresetSelect")) {
        $("rmPresetSelect").addEventListener("change", () => {
            if (!$("rmPresetSelect").value) return;
            try {
                const r = JSON.parse($("rmPresetSelect").value);
                if ($("rmBuilding") && r.building) $("rmBuilding").value = r.building;
                if ($("rmName") && r.room) $("rmName").value = r.room;
                if ($("rmDefaultLoc")) {
                    $("rmDefaultLoc").value = r.location || (r.building && r.room ? `${r.building} - ${r.room}` : (r.room || r.building || ""));
                }
                syncDefaultLocationInputs();
            } catch { }
        });
    }

    if ($("rmBuilding")) $("rmBuilding").addEventListener("input", syncDefaultLocationInputs);
    if ($("rmName")) $("rmName").addEventListener("input", syncDefaultLocationInputs);
    if ($("rmDefaultLoc")) $("rmDefaultLoc").addEventListener("input", syncDefaultLocationInputs);

    if ($("addRoomAssetRowBtn")) {
        $("addRoomAssetRowBtn").addEventListener("click", () => {
            const container = $("roomAssetRows");
            if (!container) return;
            const defLoc = ($("rmDefaultLoc") ? $("rmDefaultLoc").value : "").trim()
                || roomLabelOf({ building: $("rmBuilding")?.value, room: $("rmName")?.value });
            container.appendChild(makeRoomAssetRow({}, container.querySelectorAll("[data-asset-row]").length + 1, defLoc));
            renumberRoomAssetRows();
        });
    }

    if ($("roomAssetRows")) {
        $("roomAssetRows").addEventListener("input", e => {
            const locInput = e.target.closest('input[name="location[]"]');
            if (locInput) locInput.dataset.manual = locInput.value.trim() ? "1" : "";
        });
        $("roomAssetRows").addEventListener("click", e => {
            const btn = e.target.closest("[data-remove-asset-row]");
            if (!btn) return;
            const row = btn.closest("[data-asset-row]");
            if (row && $("roomAssetRows").querySelectorAll("[data-asset-row]").length > 1) {
                row.remove();
                renumberRoomAssetRows();
            }
        });
    }

    const setAssetForm = a => {
        const f = $("assetForm");
        if (!f) return;
        const isRoomMode = isAdminOffice();
        const roomWrap = f.querySelector("[data-room-only]");
        const supplyWrap = f.querySelector("[data-supply-only]");

        f.reset();
        f.classList.remove("was-validated");
        if ($("assetId2")) $("assetId2").value = a ? a.id : "";
        editingRoomInitialIds = [];

        if (roomWrap) {
            roomWrap.classList.toggle("d-none", !isRoomMode);
            roomWrap.querySelectorAll("#rmBuilding, #rmName, [data-asset-row] [required]").forEach(el => {
                el.required = isRoomMode;
            });
        }
        if (supplyWrap) {
            supplyWrap.classList.toggle("d-none", isRoomMode);
            supplyWrap.querySelectorAll("#nName, #nQty, #nUnit").forEach(el => {
                el.required = !isRoomMode;
            });
        }

        if (isRoomMode && $("roomAssetRows")) {
            const roomItems = editingRoomKey
                ? assetsInRoom(editingRoomKey, false).sort((x, y) => getRoomAssetName(x).localeCompare(getRoomAssetName(y)))
                : [];
            const isRoomEdit = roomItems.length > 0;
            editingRoomInitialIds = isRoomEdit ? roomItems.map(item => item.id) : [];

            populateRoomPresetSelect();
            if ($("addRoomAssetRowBtn")) $("addRoomAssetRowBtn").classList.remove("d-none");
            if ($("rmPresetSelect")) $("rmPresetSelect").closest(".col-md-3, .col-md-4")?.classList.toggle("d-none", isRoomEdit);
            if ($("assetModalT")) $("assetModalT").textContent = isRoomEdit ? `Edit ${roomLabelOf(roomItems[0])}` : "Add room assets";
            if ($("assetSave")) $("assetSave").textContent = isRoomEdit ? "Save room changes" : "Save room assets";

            $("roomAssetRows").innerHTML = "";
            if (isRoomEdit) {
                const first = normalizeRoomAsset(roomItems[0]);
                if ($("rmBuilding")) $("rmBuilding").value = first.building || buildingOf(first) || "";
                if ($("rmName")) $("rmName").value = first.room || first.location || "";
                if ($("rmDefaultLoc")) $("rmDefaultLoc").value = first.location || roomLabelOf(first) || "";
                roomItems.forEach((item, idx) => {
                    const row = makeRoomAssetRow(normalizeRoomAsset(item), idx + 1, first.location || roomLabelOf(first));
                    row.dataset.assetId = item.id;
                    $("roomAssetRows").appendChild(row);
                });
            } else {
                const initItem = a ? normalizeRoomAsset(a) : {};
                if ($("rmBuilding") && initItem.building) $("rmBuilding").value = initItem.building;
                if ($("rmName") && initItem.room) $("rmName").value = initItem.room;
                if ($("rmDefaultLoc") && initItem.location) $("rmDefaultLoc").value = initItem.location;
                $("roomAssetRows").appendChild(makeRoomAssetRow(initItem, 1, initItem.location || ""));
            }
            renumberRoomAssetRows();
            return;
        }

        const label = isSupplyPage() ? "supply" : "item";
        if ($("assetModalT")) $("assetModalT").textContent = a ? `Edit ${label}` : `Add ${label}`;
        if ($("assetSave")) $("assetSave").textContent = a ? "Save changes" : `Save ${label}`;
        if (a) {
            if ($("nName")) $("nName").value = a.name || a.article || "";
            if ($("nCat")) $("nCat").value = a.category || "Cleaning supplies";
            if ($("nQty")) $("nQty").value = a.qty ?? "";
            if ($("nUnit")) $("nUnit").value = a.unit || "";
            if ($("nLoc")) $("nLoc").value = a.location || "";
        } else if ($("nLoc") && !isSupplyPage()) {
            $("nLoc").value = "Admin Office";
        }
    };

    if ($("assetModal")) {
        $("assetModal").addEventListener("show.bs.modal", () => {
            const editTarget = pendingEdit;
            pendingEdit = null;
            setAssetForm(editTarget);
        });
        $("assetModal").addEventListener("hidden.bs.modal", () => {
            editingRoomKey = null;
            editingRoomInitialIds = [];
        });
    }

    if ($("assetForm")) {
        $("assetForm").addEventListener("submit", e => {
            e.preventDefault();
            const f = e.target;
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const eid = $("assetId2") ? $("assetId2").value : "";

            if (isAdminOffice() && $("roomAssetRows")) {
                const building = ($("rmBuilding") ? $("rmBuilding").value : "").trim();
                const room = ($("rmName") ? $("rmName").value : "").trim();
                const defaultLoc = ($("rmDefaultLoc") ? $("rmDefaultLoc").value : "").trim()
                    || (building && room ? `${building} - ${room}` : (room || building));

                const rows = [...$("roomAssetRows").querySelectorAll("[data-asset-row]")].map(row => {
                    const article = (row.querySelector('input[name="article[]"]')?.value || "").trim();
                    const description = (row.querySelector('input[name="description[]"]')?.value || "").trim();
                    const assetType = (row.querySelector('input[name="assetType[]"]')?.value || "Furniture").trim() || "Furniture";
                    const oldPropNo = (row.querySelector('input[name="oldPropNo[]"]')?.value || "").trim();
                    const newPropNo = (row.querySelector('input[name="newPropNo[]"]')?.value || "").trim();
                    const serialNo = (row.querySelector('input[name="serialNo[]"]')?.value || "").trim();
                    const unit = (row.querySelector('input[name="unit[]"]')?.value || "pcs").trim() || "pcs";
                    const qty = Math.max(0, Number(row.querySelector('input[name="qty[]"]')?.value ?? 0) || 0);
                    const condition = (row.querySelector('select[name="condition[]"]')?.value || "Serviceable").trim() || "Serviceable";
                    const location = (row.querySelector('input[name="location[]"]')?.value || "").trim() || defaultLoc;
                    const remarks = (row.querySelector('input[name="remarks[]"]')?.value || "").trim();

                    return {
                        existingId: row.dataset.assetId || "",
                        article,
                        name: article,
                        description,
                        assetType,
                        category: assetType,
                        oldPropNo,
                        newPropNo,
                        serialNo,
                        unit,
                        qty,
                        available: qty,
                        condition,
                        location,
                        remarks
                    };
                }).filter(r => r.article);

                if (!rows.length) {
                    f.classList.add("was-validated");
                    return;
                }

                const keptIds = new Set(rows.map(r => r.existingId).filter(Boolean));
                editingRoomInitialIds.forEach(oldId => {
                    if (!keptIds.has(oldId)) {
                        const removedItem = roomItemOf(oldId);
                        if (removedItem) {
                            const removedLabel = getRoomAssetName(removedItem) || removedItem.id;
                            roomStore().remove(oldId, `Removed ${removedLabel} from ${defaultLoc}`);
                        }
                    }
                });

                rows.forEach(r => {
                    const existing = r.existingId ? roomItemOf(r.existingId) : null;
                    const brokenCount = existing ? Math.max(0, Number(existing.broken) || 0) : 0;
                    const payload = {
                        article: r.article,
                        name: r.name,
                        description: r.description,
                        qrCode: existing ? (existing.qrCode || "") : "",
                        assetType: r.assetType,
                        category: r.category,
                        oldPropNo: r.oldPropNo,
                        newPropNo: r.newPropNo,
                        serialNo: r.serialNo,
                        unit: r.unit,
                        qty: r.qty,
                        available: r.qty,
                        broken: brokenCount,
                        condition: r.condition,
                        building,
                        room,
                        location: r.location,
                        remarks: r.remarks
                    };
                    if (existing) {
                        roomStore().patch(r.existingId, {
                            ...payload,
                            tag: existing.tag || nextTagIn(roomStore(), "RM")
                        }, `Updated ${r.article} in ${r.location} (${r.qty} ${r.unit}, ${r.condition})`);
                    } else {
                        roomStore().add({
                            ...payload,
                            tag: nextTagIn(roomStore(), "RM")
                        }, `Added ${r.article} to ${r.location} (${r.qty} ${r.unit}, ${r.condition})`);
                    }
                });

                editingRoomInitialIds = [];
                toast(rows.length > 1 ? `Saved ${rows.length} assets for ${defaultLoc}` : `Saved ${rows[0].article} for ${defaultLoc}`);
                const m = modal("#assetModal");
                if (m) m.hide();
                renderAll();
                return;
            }

            const store = invStore();
            const f2 = e.target, tag = $("nTag");
            const defaultPrefix = isSupplyPage() ? "AS" : "AST";
            if (tag) {
                tag.setCustomValidity(store.all().some(a => a.id !== eid && String(a.tag || "").toLowerCase() === tag.value.trim().toLowerCase()) ? "dup" : "");
            }
            if (!f2.checkValidity()) {
                f2.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f2));
            const existing = eid ? invItemOf(eid) : null;
            const resolvedTag = tag
                ? ((tag.value || "").trim() || (existing && existing.tag) || nextTagIn(store, defaultPrefix))
                : ((existing && existing.tag) || nextTagIn(store, defaultPrefix));
            const data = {
                name: (d.name || "").trim(),
                qrCode: existing ? (existing.qrCode || "") : "",
                tag: resolvedTag,
                category: d.category,
                qty: Number(d.qty),
                unit: (d.unit || "").trim(),
                location: $("nLoc") ? (d.location || "").trim() : (existing ? existing.location : (isSupplyPage() ? "FAMO Storage" : "Admin Office"))
            };
            if (eid) {
                store.patch(eid, data, "Details updated" + (existing && existing.qty !== data.qty ? ` (quantity ${existing.qty ?? 0} to ${data.qty})` : ""));
                toast(`${data.name} updated`);
            } else {
                store.add({ ...data, condition: "Good" }, `Added to inventory (${data.qty} ${data.unit})`);
                toast(`${data.name} added to the inventory`);
            }
            const m = modal("#assetModal");
            if (m) m.hide();
            renderAll();
        });
    }

    if ($("inventoryForm")) {
        $("inventoryForm").addEventListener("submit", e => {
            e.preventDefault();
            const f = e.target;
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const eid = $("invItemId") ? $("invItemId").value : "";
            const store = invStore();
            const existing = eid ? invItemOf(eid) : null;
            const itemName = String(d.name || d.article || existing?.name || existing?.article || "").trim();
            const data = {
                name: itemName,
                article: itemName,
                qrCode: existing ? (existing.qrCode || "") : "",
                tag: (existing && existing.tag) || nextTagIn(store, "AST"),
                category: d.category || existing?.category || "Other",
                qty: Number(d.qty ?? 0),
                unit: String(d.unit || existing?.unit || "pcs").trim() || "pcs",
                location: String(d.location || existing?.location || "Admin Office").trim() || "Admin Office"
            };
            if (eid) {
                store.patch(
                    eid,
                    data,
                    "Details updated" + (existing && existing.qty !== data.qty ? ` (quantity ${existing.qty ?? 0} to ${data.qty})` : "")
                );
                toast(`${data.name} updated`);
            } else {
                store.add({ ...data, condition: "Serviceable" }, `Added to Admin Office inventory (${data.qty} ${data.unit})`);
                toast(`${data.name} added to Admin Office inventory`);
            }
            const m = modal("#inventoryModal");
            if (m) m.hide();
            renderAll();
        });
    }

    const setInventoryForm = a => {
        const f = $("inventoryForm");
        if (!f) return;
        f.reset();
        f.classList.remove("was-validated");
        if ($("invItemId")) $("invItemId").value = a ? a.id : "";
        if ($("invModalT")) $("invModalT").textContent = a ? "Edit item" : "Add item";
        if ($("invSave")) $("invSave").textContent = a ? "Save changes" : "Save item";
        if (a) {
            if ($("invName")) $("invName").value = a.name || a.article || "";
            if ($("nCat")) $("nCat").value = a.category || a.assetType || "Furniture";
            if ($("nQty")) $("nQty").value = a.qty ?? 0;
            if ($("nUnit")) $("nUnit").value = a.unit || "pcs";
        }
    };

    if ($("inventoryModal")) {
        $("inventoryModal").addEventListener("show.bs.modal", () => {
            setInventoryForm(pendingInvEdit);
            pendingInvEdit = null;
        });
    }

    const showStep = confirmStep => {
        if ($("delChoices")) $("delChoices").classList.toggle("d-none", confirmStep);
        if ($("delConfirm")) $("delConfirm").classList.toggle("d-none", !confirmStep);
        if ($("delGo")) $("delGo").classList.toggle("d-none", !confirmStep);
        if ($("delT")) $("delT").textContent = confirmStep ? "Delete permanently?" : "Remove this item?";
    };

    function openDelete(a, kind, permanentOnly) {
        if (!a) return;
        delId = a.id;
        delKind = kind;
        const displayTitle = kind === "room"
            ? (getRoomAssetName(a) || recordLabelOf(a) || a.id)
            : (a.name || a.article || recordLabelOf(a) || a.id);
        const codeText = a.tag || a.newPropNo || a.oldPropNo || a.id;
        if ($("delItem")) {
            $("delItem").innerHTML = `<b>${esc(displayTitle)}</b> <span class="text-secondary">(${esc(codeText)})</span>`;
        }
        if ($("delBack")) $("delBack").classList.toggle("d-none", permanentOnly);
        showStep(permanentOnly);
        const m = modal("#delAssetModal");
        if (m) m.show();
    }

    if ($("assetRows")) {
        $("assetRows").addEventListener("click", e => {
            const b = e.target.closest("[data-act]");
            if (!b) return;
            const { act, rkey, id } = b.dataset;

            if (isSupplyPage()) {
                const store = invStore();
                const a = invItemOf(id);
                if (!a) return;
                const itemLabel = a.name || a.article || recordLabelOf(a);
                if (act === "edit") {
                    pendingEdit = a;
                    const m = modal("#assetModal");
                    if (m) m.show();
                } else if (act === "restore") {
                    store.patch(id, { archived: false, archivedAt: null }, "Restored from archive");
                    toast(`${itemLabel} restored`);
                    renderAll();
                } else {
                    openDelete(a, "inv", act === "purge");
                }
                return;
            }

            if (!rkey) return;
            const arch = assetView === "archived";
            const items = assetsInRoom(rkey, arch);
            if (!items.length) return;
            const roomTitle = roomLabelOf(items[0]);

            if (act === "monitor") {
                openRoomMonitor(rkey, arch);
            } else if (act === "edit-room") {
                editingRoomKey = rkey;
                const m = modal("#assetModal");
                if (m) m.show();
            } else if (act === "restore-room") {
                items.forEach(a => roomStore().patch(a.id, { archived: false, archivedAt: null }, "Restored from archive"));
                toast(`${roomTitle} restored`);
                renderAll();
            } else if (act === "del-room" || act === "purge-room") {
                openConfirmDelete({
                    title: act === "purge-room" ? `Delete ${roomTitle} assets permanently?` : `Archive ${roomTitle} assets?`,
                    item: `${roomTitle} (${items.length} ${items.length === 1 ? "asset" : "assets"})`,
                    desc: act === "purge-room"
                        ? "All room assets in this room will be removed permanently. This cannot be undone."
                        : "All assets in this room will be moved to the archive and can be restored anytime.",
                    btnText: act === "purge-room" ? "Delete permanently" : "Move to archive",
                    onConfirm: () => {
                        if (act === "purge-room") {
                            items.forEach(a => roomStore().remove(a.id, "Deleted permanently"));
                            toast(`${roomTitle} assets deleted permanently`);
                        } else {
                            items.forEach(a => roomStore().patch(a.id, { archived: true, archivedAt: Date.now() }, "Moved to archive"));
                            toast(`${roomTitle} moved to archive`);
                        }
                        renderAll();
                    }
                });
            }
        });
    }

    if ($("invRows")) {
        $("invRows").addEventListener("click", e => {
            const b = e.target.closest("button[data-act]");
            if (!b) return;
            const store = invStore();
            const { act, id } = b.dataset;
            const a = invItemOf(id);
            if (!a) return;
            const itemLabel = a.name || a.article || recordLabelOf(a);
            if (act === "edit") {
                pendingInvEdit = a;
                const m = modal("#inventoryModal");
                if (m) m.show();
            } else if (act === "restore") {
                store.patch(id, { archived: false, archivedAt: null }, "Restored from archive");
                toast(`${itemLabel} restored`);
                renderAll();
            } else {
                openDelete(a, "inv", act === "purge");
            }
        });
    }

    const targetStoreForDel = () => (delKind === "room" ? roomStore() : invStore());
    const targetItemForDel = () => (delKind === "room" ? roomItemOf(delId) : invItemOf(delId));

    if ($("chArchive")) {
        $("chArchive").addEventListener("click", () => {
            const a = targetItemForDel(); if (!a) return;
            targetStoreForDel().patch(delId, { archived: true, archivedAt: Date.now() }, "Moved to archive");
            modal("#delAssetModal").hide(); toast(`${a.name} moved to the archive`); renderAll(); refreshRoomMonitorIfOpen();
        });
    }
    if ($("delGo")) {
        $("delGo").addEventListener("click", () => {
            const a = targetItemForDel(); if (!a) return;
            targetStoreForDel().remove(delId, "Deleted permanently");
            modal("#delAssetModal").hide(); toast(`${a.name} deleted permanently`); renderAll(); refreshTickets(); refreshRoomMonitorIfOpen();
        });
    }
    if ($("chPurge")) $("chPurge").addEventListener("click", () => showStep(true));
    if ($("delBack")) $("delBack").addEventListener("click", () => showStep(false));

    /* reports */
    function renderReports() {
        const bodyEl = $("reportBody");
        if (!bodyEl) return;
        const page = document.body.dataset.page || document.body.dataset.role || "famo";
        const isOffice = page === "admin_office";

        const T = Tickets.all().filter(t => !t.archived);
        const A = invStore().all().filter(a => !a.archived);
        const R = isOffice ? roomStore().all().filter(a => !a.archived).map(normalizeRoomAsset) : [];
        const C = Cleanings.all();
        const L = Loans.all();
        const fixed = T.filter(t => t.status === "Fixed");

        const times = fixed.filter(t => t.fixedAt).map(t => t.fixedAt - t.createdAt);
        const avg = times.length ? times.reduce((x, y) => x + y, 0) / times.length / 36e5 : null;
        const avgTxt = avg === null ? "-" : avg < 48 ? avg.toFixed(1) + " h" : (avg / 24).toFixed(1) + " days";
        const fixedRate = T.length ? Math.round(fixed.length / T.length * 100) + "%" : "-";

        const panel = (title, data) =>
            `<div class="col-md-6"><div class="panel"><h3 class="h6 mb-3">${esc(title)}</h3>${bars(data)}</div></div>`;

        const renderCards = (items, colClass = "col-6 col-md-4 col-lg") =>
            `<div class="row g-3 mb-3 align-items-stretch">${items.map(([n, l]) =>
                `<div class="${colClass}"><div class="panel stat h-100"><div class="n">${esc(n)}</div><div class="text-secondary small">${esc(l)}</div></div></div>`
            ).join("")}</div>`;

        if (isOffice) {
            const totalUnits = A.reduce((sum, a) => sum + (Number(a.qty) || 0), 0);
            const roomUnits = R.reduce((sum, a) => sum + (Number(a.available ?? a.qty) || 0), 0);
            const activeLoans = L.filter(x => x.status === "Borrowed").length;
            const returnedLoans = L.filter(x => x.status === "Returned").length;
            const stats = [
                [R.length || A.length, R.length ? "Active Room Assets" : "Active Assets"],
                [R.length ? roomUnits : totalUnits, "Total Units on Hand"],
                [activeLoans, "Active Borrowed"],
                [returnedLoans, "Returned Loans"]
            ];

            const byType = R.length
                ? tally(R, a => a.assetType || a.category || "Uncategorized")
                : tally(A, a => a.category || a.assetType || "Uncategorized");
            const byLocation = R.length
                ? tally(R, a => a.location || roomLabelOf(a) || "Unspecified")
                : tally(A, a => a.location || "Unspecified");
            const byCondition = R.length
                ? tally(R, a => a.condition || ((Number(a.broken) || 0) > 0 && (Number(a.available) || 0) === 0 ? "Unserviceable" : "Serviceable"))
                : null;

            bodyEl.innerHTML = `<p class="text-secondary small">Office report &bull; Generated ${esc(fmt(Date.now()))}</p>` +
                renderCards(stats, "col-6 col-md-3") +
                `<div class="row g-3">` +
                panel("Assets by type", byType) +
                panel("Assets by location", byLocation) +
                (byCondition ? panel("Room assets by condition", byCondition) : "") +
                panel("Borrowing records by status", tally(L, x => x.status || "Unknown")) +
                `</div>`;
            return;
        }

        const cleanedTodayCount = C.filter(doneToday).length;
        const totalsByType = C.reduce((o, c) => {
            o[c.areaType] = (o[c.areaType] || 0) + logOf(c).length;
            return o;
        }, {});
        const stats = [
            [C.length, "Facilities listed"],
            [cleanedTodayCount, "Cleaned today"],
            [T.length, "Damage reports"],
            [fixedRate, "Issues fixed"],
            [avgTxt, "Avg. repair time"]
        ];

        bodyEl.innerHTML = `<p class="text-secondary small">FAMO report &bull; Generated ${esc(fmt(Date.now()))}</p>` +
            renderCards(stats, "col-6 col-md-4 col-lg") +
            `<div class="row g-3">` +
            panel("Facility cleaning today", tally(C, c => doneToday(c) ? "Cleaned" : "For Cleaning")) +
            panel("Total times cleaned, by area type", totalsByType) +
            panel("Repair progress (by status)", tally(T, t => t.status)) +
            panel("Damage issues by type", tally(T, t => t.category)) +
            `</div>`;
    }

    /* history: activity log + archive */
    function renderHistory() {
        const logRowsEl = $("logRows");
        if (!logRowsEl) return;
        const store = invStore();
        const invKind = isSupplyPage() ? "supply" : "asset";
        const invLabel = isSupplyPage() ? "Supply" : "Item";
        const kindLabels = {
            ticket: "Report",
            asset: "Asset",
            room: "Room Asset",
            room_asset: "Room Asset",
            supply: "Supply",
            cleaning: "Cleaning",
            loan: "Borrowing",
            office: "Admin Office"
        };
        const q = ($("gSearch") ? $("gSearch").value : "").trim().toLowerCase();
        const k = $("gKind") ? $("gKind").value : "";
        const logs = Log.all()
            .filter(g => (!k || g.kind === k) && (!q || String(g.text || "").toLowerCase().includes(q)))
            .slice(0, 200);

        logRowsEl.innerHTML = logs.length ? logs.map(g => `<tr><td class="small text-nowrap">${esc(fmtT(g.createdAt))}</td><td><span class="badge text-bg-light border">${esc(kindLabels[g.kind] || g.kind)}</span></td><td>${esc(g.text)}</td></tr>`).join("")
            : `<tr><td colspan="3" class="empty">No activity yet.</td></tr>`;

        const archRowsEl = $("archRows");
        if (!archRowsEl) return;

        const arch = [
            ...Tickets.all().filter(t => t.archived).map(t => ({
                k: "ticket",
                label: "Report",
                o: t,
                name: t.title || t.article || recordLabelOf(t)
            })),
            ...store.all().filter(a => a.archived).map(a => ({
                k: invKind,
                label: invLabel,
                o: a,
                name: `${a.name || a.article || recordLabelOf(a)} (${a.tag || a.newPropNo || a.oldPropNo || a.id})`
            })),
            ...(isAdminOffice() ? roomStore().all().filter(a => a.archived).map(rawItem => {
                const a = normalizeRoomAsset(rawItem);
                const artName = getRoomAssetName(a) || a.id;
                const propCode = a.newPropNo || a.oldPropNo || a.tag || "";
                const locLabel = a.location || roomLabelOf(a);
                return {
                    k: "room",
                    label: "Room Asset",
                    o: a,
                    name: `${artName} (${a.available ?? a.qty ?? 0} ${a.unit || "pcs"}, ${a.condition})${propCode ? ` · ${propCode}` : ""} · ${locLabel}`
                };
            }) : [])
        ].sort((x, y) => (Number(y.o?.archivedAt) || 0) - (Number(x.o?.archivedAt) || 0));

        archRowsEl.innerHTML = arch.length ? arch.map(x => `<tr><td><span class="badge text-bg-light border">${esc(x.label)}</span></td>
          <td><span class="tid">${esc(x.o.id)}</span><div class="fw-semibold">${esc(x.name)}</div></td><td class="small">${esc(fmtT(x.o.archivedAt))}</td>
          <td class="text-end text-nowrap"><button type="button" class="btn btn-sm btn-success" data-act="restore" data-k="${esc(x.k)}" data-id="${esc(x.o.id)}">Restore</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-act="purge" data-k="${esc(x.k)}" data-id="${esc(x.o.id)}">Delete forever</button></td></tr>`).join("")
            : `<tr><td colspan="4" class="empty">Nothing archived.</td></tr>`;
    }

    if ($("archRows")) {
        $("archRows").addEventListener("click", e => {
            const b = e.target.closest("button[data-act]");
            if (!b) return;
            const { act, k, id } = b.dataset;
            const c = k === "ticket" ? Tickets : (k === "room" ? roomStore() : invStore());
            if (act === "restore") {
                if (k === "ticket") {
                    const t = Tickets.all().find(x => x.id === id);
                    let nextDeducted = Number(t?.deductedQty) || 0;
                    let affectedId = t?.affectedAssetId || null;
                    if (t) {
                        mutateRoomAssets(raw => {
                            const before = Number(t.deductedQty) || 0;
                            const copy = { ...t, archived: false, archivedAt: null };
                            handleTicketLifecycle(raw, copy, {
                                isNew: false,
                                previousStatus: isResolvedStatus(t.status) ? t.status : "Fixed",
                                nextStatus: t.status
                            });
                            nextDeducted = Number(copy.deductedQty) || 0;
                            affectedId = copy.affectedAssetId || affectedId;
                            return nextDeducted !== before;
                        });
                    }
                    c.patch(id, {
                        archived: false,
                        archivedAt: null,
                        affectedAssetId: affectedId,
                        deductedQty: nextDeducted
                    }, "Restored from archive");
                } else {
                    c.patch(id, { archived: false, archivedAt: null }, "Restored from archive");
                }
                toast(`${id} restored`);
                if (typeof renderAll === "function") renderAll();
                if (typeof refreshTickets === "function") refreshTickets();
                refreshRoomMonitorIfOpen();
                window.dispatchEvent(new Event("storage"));
            } else if (act === "purge") {
                openConfirmDelete({
                    title: `Delete ${id} forever?`,
                    item: id,
                    desc: "This can't be undone. The activity log keeps a record of it.",
                    btnText: "Delete forever",
                    onConfirm: () => {
                        (c === Tickets ? (Tickets.all().find(t => t.id === id) || {}).photos || [] : []).forEach(p => {
                            revokePhotoUrl(p);
                            PhotoDB.remove(p).catch(() => { });
                        });
                        c.remove(id, "Deleted forever");
                        toast(`${id} deleted forever`);
                        if (typeof renderAll === "function") renderAll();
                        if (typeof refreshTickets === "function") refreshTickets();
                        refreshRoomMonitorIfOpen();
                    }
                });
            }
        });
    }

    ["gSearch", "gKind"].forEach(id => {
        const el = $(id);
        if (el) el.addEventListener("input", renderHistory);
    });

    const renderAll = () => {
        if (typeof renderPersonnel === "function") renderPersonnel();
        if (typeof renderCleanings === "function") renderCleanings();
        if (typeof renderAssets === "function") renderAssets();
        if (typeof renderReports === "function") renderReports();
        if (typeof renderHistory === "function") renderHistory();
        if (typeof refreshRoomMonitorIfOpen === "function") refreshRoomMonitorIfOpen();
    };

    window.addEventListener("storage", renderAll);
    ["cSearch", "cStatus", "cType"].forEach(id => {
        const el = $(id);
        if (el) el.addEventListener("input", renderCleanings);
    });
    ["sSearch", "invSearch"].forEach(id => {
        const el = $(id);
        if (el) el.addEventListener("input", renderAssets);
    });
    ["assetCatFilter", "assetBuildingFilter", "supplyCatFilter", "invCatFilter"].forEach(id => {
        const el = $(id);
        if (el) el.addEventListener("change", renderAssets);
    });
    document.addEventListener("shown.bs.tab", e => {
        if (e.target.closest("#adminTabs, #adminBottomNav, .damage-subtabs")) {
            renderAll();
        }
    });
}

/* ---------- Client login (accounts are kept in this browser) ---------- */
const Users = {
    all() {
        try {
            const parsed = JSON.parse(localStorage.getItem("fixit_users"));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    },
    save(l) {
        localStorage.setItem("fixit_users", JSON.stringify(Array.isArray(l) ? l : []));
    }
};

const currentUser = () => {
    const id = localStorage.getItem("fixit_session");
    if (!id) return null;
    return Users.all().find(u => u.idNo === id) || null;
};

async function hashPw(pw, salt) {
    const text = salt + ":" + pw;
    if (window.crypto && crypto.subtle) {
        const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
        return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
    }
    let h = 5381;
    for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
    return "x" + (h >>> 0).toString(16);
}

/* ---------- Auto log-out when idle, and edit profile ---------- */
const IDLE_MS = 15 * 60 * 1000;
const IDLE_EVENTS = ["mousemove", "keydown", "click", "touchstart", "scroll"];
const Idle = {
    t: null,
    on: false,
    cb: null,
    bump: () => {
        clearTimeout(Idle.t);
        Idle.t = setTimeout(() => Idle.cb && Idle.cb(), IDLE_MS);
    },
    start(cb) {
        this.cb = cb;
        if (!this.on) {
            this.on = true;
            IDLE_EVENTS.forEach(ev => document.addEventListener(ev, this.bump, { passive: true }));
        }
        this.bump();
    },
    stop() {
        clearTimeout(Idle.t);
        if (this.on) {
            this.on = false;
            IDLE_EVENTS.forEach(ev => document.removeEventListener(ev, this.bump));
        }
    }
};

function closeEverything() {
    document.querySelectorAll(".modal.show").forEach(m => {
        const i = window.bootstrap?.Modal?.getInstance(m);
        if (i) i.hide();
    });
    document.querySelectorAll(".offcanvas.show").forEach(o => {
        const i = window.bootstrap?.Offcanvas?.getInstance(o);
        if (i) i.hide();
    });
}

function initProfile(cfg) {
    const form = $("profileForm"), modalEl = $("profileModal"), err = $("profErr");
    if (!form || !modalEl || !err) return;
    const pwIds = ["pfCur", "pfNew", "pfNew2"];
    addEyes(modalEl);
    let mode = "name";
    const fail = m => {
        err.textContent = m;
        err.classList.remove("d-none");
    };
    const done = msg => {
        if (window.bootstrap?.Modal) {
            bootstrap.Modal.getOrCreateInstance(modalEl).hide();
        }
        if (typeof window.refreshAuth === "function") window.refreshAuth();
        toast(msg);
    };
    const setMode = m => {
        mode = m;
        err.classList.add("d-none");
        form.classList.remove("was-validated");
        modalEl.querySelectorAll("[data-pf]").forEach(b => {
            const on = b.dataset.pf === m;
            b.classList.toggle("active", on);
            b.setAttribute("aria-pressed", on);
        });
        if ($("pfPaneName")) $("pfPaneName").classList.toggle("d-none", m !== "name");
        if ($("pfPanePw")) $("pfPanePw").classList.toggle("d-none", m !== "pw");
        if ($("pfName")) $("pfName").required = m === "name";
        pwIds.forEach(id => {
            const el = $(id);
            if (el) {
                el.required = m === "pw";
                el.value = "";
                el.readOnly = true;
            }
        });
        modalEl.querySelectorAll(".pw-eye").forEach(b => {
            if (typeof b.reset === "function") b.reset();
        });
    };
    pwIds.forEach(id => {
        const el = $(id);
        if (el) el.addEventListener("focus", e => { e.target.readOnly = false; });
    });
    modalEl.querySelectorAll("[data-pf]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.pf)));
    window.openProfile = () => {
        const u = cfg.get();
        if (!u) return;
        if ($("pfName")) $("pfName").value = u.name || "";
        if ($("pfId")) $("pfId").value = cfg.idText(u) || "";
        setMode("name");
        if (window.bootstrap?.Modal) {
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    };
    modalEl.addEventListener("hidden.bs.modal", () => setMode("name"));
    form.addEventListener("submit", async e => {
        e.preventDefault();
        err.classList.add("d-none");
        if (!form.checkValidity()) {
            form.classList.add("was-validated");
            return;
        }
        const u = cfg.get();
        if (!u) return;
        if (mode === "name") {
            const name = $("pfName") ? $("pfName").value.trim() : "";
            if (!name) return fail("Enter your name.");
            if (name === u.name) return fail("That is already your name.");
            cfg.save(u, { name });
            done("Name updated");
        } else {
            const cur = $("pfCur") ? $("pfCur").value : "";
            const n1 = $("pfNew") ? $("pfNew").value : "";
            const n2 = $("pfNew2") ? $("pfNew2").value : "";
            if (u.pw !== await hashPw(cur, cfg.salt(u))) return fail("Your current password is wrong.");
            if (n1.length < 6) return fail("Use a new password with at least 6 characters.");
            if (n1 === cur) return fail("The new password must be different from the current one.");
            if (n1 !== n2) return fail("The two new passwords do not match.");
            cfg.save(u, { pw: await hashPw(n1, cfg.salt(u)) });
            done("Password updated");
        }
    });
}

function fillChip(id, name, meta) {
    const c = $(id);
    if (!c) return;
    const safeName = String(name ?? "");
    const av = c.querySelector(".user-avatar");
    const whoEl = c.querySelector(".who-name");
    const metaEl = c.querySelector(".who-meta");
    if (av) av.textContent = (safeName.trim().charAt(0) || "?").toUpperCase();
    if (whoEl) whoEl.textContent = safeName;
    if (metaEl) metaEl.textContent = String(meta ?? "");
}

function addEyes(gate) {
    if (!gate) return;
    const svg = p => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const eyeOpen = svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>');
    const eyeShut = svg('<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>');
    gate.querySelectorAll('input[type="password"]').forEach(inp => {
        if (inp.parentElement && inp.parentElement.classList.contains("pw-wrap")) return;
        const wrap = document.createElement("div");
        wrap.className = "pw-wrap";
        if (inp.parentNode) {
            inp.parentNode.insertBefore(wrap, inp);
        }
        wrap.appendChild(inp);
        const fb = wrap.nextElementSibling;
        if (fb && fb.classList.contains("invalid-feedback")) wrap.appendChild(fb);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pw-eye";
        const set = shown => {
            inp.type = shown ? "text" : "password";
            b.innerHTML = shown ? eyeOpen : eyeShut;
            b.setAttribute("aria-label", shown ? "Hide password" : "Show password");
            b.setAttribute("aria-pressed", String(!!shown));
        };
        b.reset = () => set(false);
        b.addEventListener("click", () => set(inp.type === "password"));
        set(false);
        wrap.appendChild(b);
    });
}

function initAuth() {
    const gate = $("authGate"), app = document.querySelector("main"), nav = document.querySelector(".topbar nav");
    if (!gate || !app || !nav) return;
    const picBtn = $("topProfilePicBtn");
    const picAvatar = picBtn ? picBtn.querySelector(".user-avatar") : null;
    addEyes(gate);

    const logoutNow = () => {
        localStorage.removeItem("fixit_session");
        apply();
        toast("You have been logged out");
    };
    window.doLogout = logoutNow;

    const apply = () => {
        const u = currentUser();
        gate.classList.toggle("d-none", !!u);
        app.classList.toggle("d-none", !u);
        nav.querySelectorAll("button[data-bs-toggle]").forEach(b => b.classList.toggle("d-none", !u));
        if (picBtn) {
            picBtn.classList.toggle("d-none", !u);
            if (picAvatar) {
                picAvatar.textContent = u && u.name ? u.name.trim().charAt(0).toUpperCase() : "";
            }
        }
        if (u) {
            Idle.start(() => {
                closeEverything();
                localStorage.removeItem("fixit_session");
                apply();
                toast("You were logged out after 15 minutes of inactivity.");
            });
        } else {
            Idle.stop();
        }
        gate.querySelectorAll(".pw-eye").forEach(b => {
            if (typeof b.reset === "function") b.reset();
        });
        window.dispatchEvent(new Event("authchange"));
    };

    const fail = (id, m) => {
        const el = $(id);
        if (el) {
            el.textContent = m;
            el.classList.remove("d-none");
        }
    };

    if (picBtn) {
        picBtn.addEventListener("click", () => {
            const sheetEl = $("accountSheet");
            if (window.innerWidth < 768 && sheetEl && window.bootstrap?.Offcanvas) {
                bootstrap.Offcanvas.getOrCreateInstance(sheetEl).show();
            } else if (typeof window.openProfile === "function") {
                window.openProfile();
            }
        });
    }

    if ($("loginForm")) {
        $("loginForm").addEventListener("submit", async e => {
            e.preventDefault();
            const f = e.target;
            if ($("loginErr")) $("loginErr").classList.add("d-none");
            if ($("loginOk")) $("loginOk").classList.add("d-none");
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const id = String(d.idNo || "").trim().toLowerCase();
            const u = Users.all().find(x => String(x.idNo || "").toLowerCase() === id);
            if (!u || u.pw !== await hashPw(d.password || "", id)) return fail("loginErr", "Wrong ID number or password.");
            localStorage.setItem("fixit_session", u.idNo);
            f.reset();
            f.classList.remove("was-validated");
            apply();
            toast("Welcome back, " + u.name);
        });
    }

    if ($("regForm")) {
        $("regForm").addEventListener("submit", async e => {
            e.preventDefault();
            const f = e.target;
            if ($("regErr")) $("regErr").classList.add("d-none");
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const idNo = String(d.idNo || "").trim();
            const users = Users.all();
            if (users.some(u => String(u.idNo || "").toLowerCase() === idNo.toLowerCase())) {
                return fail("regErr", "This ID number already has an account. Try logging in.");
            }
            if ((d.password || "").length < 6) return fail("regErr", "Use a password with at least 6 characters.");
            if (d.password !== d.confirm) return fail("regErr", "The two passwords do not match.");
            const cleanName = String(d.name || "").trim();
            users.push({
                idNo,
                name: cleanName,
                role: d.role,
                pw: await hashPw(d.password, idNo.toLowerCase()),
                createdAt: Date.now()
            });
            Users.save(users);
            f.reset();
            f.classList.remove("was-validated");
            gate.querySelectorAll(".pw-eye").forEach(b => {
                if (typeof b.reset === "function") b.reset();
            });
            const loginTab = document.querySelector('[data-bs-target="#paneLogin"]');
            if (loginTab && window.bootstrap?.Tab) {
                bootstrap.Tab.getOrCreateInstance(loginTab).show();
            }
            if ($("lgId")) $("lgId").value = idNo;
            if ($("loginOk")) {
                $("loginOk").textContent = "Account created for " + cleanName + ". Please log in.";
                $("loginOk").classList.remove("d-none");
            }
            if ($("lgPw")) $("lgPw").focus();
        });
    }

    if ($("sideLogoutBtn")) {
        $("sideLogoutBtn").addEventListener("click", logoutNow);
    }

    initProfile({
        get: currentUser,
        salt: u => u.idNo.toLowerCase(),
        idText: u => u.idNo,
        save: (u, patch) => {
            const l = Users.all();
            const target = l.find(x => x.idNo === u.idNo);
            if (target) Object.assign(target, patch);
            Users.save(l);
        }
    });
    window.refreshAuth = apply;
    apply();
}

/* ---------- Admin login (account is kept in this browser) ---------- */
function initAdminAuth() {
    const gate = $("authGate"), app = document.querySelector("main"), nav = document.querySelector(".topbar nav");
    if (!gate || !app || !nav) return;
    const picBtn = $("topProfilePicBtn");
    const picAvatar = picBtn ? picBtn.querySelector(".user-avatar") : null;
    addEyes(gate);
    const admins = () => {
        try {
            const parsed = JSON.parse(localStorage.getItem("fixit_admins"));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };
    const current = () => {
        const u = sessionStorage.getItem("fixit_admin_session");
        if (!u) return null;
        return admins().find(a => a.username === u) || null;
    };
    const fail = (id, m) => {
        const el = $(id);
        if (el) {
            el.textContent = m;
            el.classList.remove("d-none");
        }
    };
    const apply = () => {
        const u = current(), setup = admins().length === 0;
        gate.classList.toggle("d-none", !!u);
        app.classList.toggle("d-none", !u);
        if (picBtn) {
            picBtn.classList.toggle("d-none", !u);
            if (picAvatar) {
                picAvatar.textContent = u && u.name ? u.name.trim().charAt(0).toUpperCase() : "A";
            }
        }
        if (u) {
            Idle.start(() => {
                closeEverything();
                sessionStorage.removeItem("fixit_admin_session");
                apply();
                toast("You were logged out after 15 minutes of inactivity.");
            });
        } else {
            Idle.stop();
        }
        if ($("loginForm")) $("loginForm").classList.toggle("d-none", setup);
        if ($("setupForm")) $("setupForm").classList.toggle("d-none", !setup);
        if ($("gateTitle")) $("gateTitle").textContent = setup ? "Set up the admin account" : "Admin sign in";
        if ($("gateHint")) $("gateHint").textContent = setup ? "No admin account exists yet. Create the first one." : "Log in to manage assets, reports, history, personnel, and damage reports.";
        if (u) sessionStorage.setItem("fixit_admin_name", u.name);
        else sessionStorage.removeItem("fixit_admin_name");
        gate.querySelectorAll(".pw-eye").forEach(b => {
            if (typeof b.reset === "function") b.reset();
        });
        window.dispatchEvent(new Event("authchange"));
    };
    if ($("loginForm")) {
        $("loginForm").addEventListener("submit", async e => {
            e.preventDefault();
            const f = e.target;
            if ($("loginErr")) $("loginErr").classList.add("d-none");
            if ($("loginOk")) $("loginOk").classList.add("d-none");
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const id = String(d.username || "").trim().toLowerCase();
            const a = admins().find(x => String(x.username || "").toLowerCase() === id);
            if (!a || a.pw !== await hashPw(d.password || "", "admin:" + id)) return fail("loginErr", "Wrong username or password.");
            sessionStorage.setItem("fixit_admin_session", a.username);
            f.reset();
            f.classList.remove("was-validated");
            apply();
            toast("Welcome, " + a.name);
        });
    }
    if ($("setupForm")) {
        $("setupForm").addEventListener("submit", async e => {
            e.preventDefault();
            const f = e.target;
            if ($("setupErr")) $("setupErr").classList.add("d-none");
            if (!f.checkValidity()) {
                f.classList.add("was-validated");
                return;
            }
            const d = Object.fromEntries(new FormData(f));
            const username = String(d.username || "").trim();
            if ((d.password || "").length < 6) return fail("setupErr", "Use a password with at least 6 characters.");
            if (d.password !== d.confirm) return fail("setupErr", "The two passwords do not match.");
            const cleanName = String(d.name || "").trim();
            localStorage.setItem("fixit_admins", JSON.stringify([{
                username,
                name: cleanName,
                pw: await hashPw(d.password, "admin:" + username.toLowerCase()),
                createdAt: Date.now(),
                personnel: []
            }]));
            f.reset();
            f.classList.remove("was-validated");
            apply();
            if ($("lgId")) $("lgId").value = username;
            if ($("loginOk")) {
                $("loginOk").textContent = "Admin account created. Please log in.";
                $("loginOk").classList.remove("d-none");
            }
            if ($("lgPw")) $("lgPw").focus();
        });
    }
    initProfile({
        get: current,
        salt: u => "admin:" + u.username.toLowerCase(),
        idText: u => u.username,
        save: (u, patch) => {
            const l = admins();
            const target = l.find(x => x.username === u.username);
            if (target) Object.assign(target, patch);
            localStorage.setItem("fixit_admins", JSON.stringify(l));
        }
    });
    window.refreshAuth = apply;
    apply();
}

function performAdminLogout() {
    sessionStorage.removeItem("fixit_admin_session");
    sessionStorage.removeItem("fixit_admin_name");
    if (typeof window.refreshAuth === "function") {
        window.refreshAuth();
    }
    toast("You have been logged out");
}

function initAdminSidebarAndAvatars() {
    const page = (document.body.dataset.page || document.body.dataset.role || "").toLowerCase();
    const isAdminPage = page === "admin" || page === "famo" || page === "admin_office";
    if (!isAdminPage) return;

    if (page === "famo") {
        document.querySelectorAll(".topbar .user-menu").forEach(el => el.remove());
    }

    document.addEventListener("click", e => {
        const logoutEl = e.target.closest("aside button, aside a, .sidebar button, .sidebar a, [data-logout], #logoutBtn, #asideLogout");
        if (logoutEl) {
            const txt = (logoutEl.textContent || "").trim().toLowerCase();
            if (logoutEl.matches("[data-logout], #logoutBtn, #asideLogout") || txt === "log out" || txt === "logout") {
                e.preventDefault();
                performAdminLogout();
                return;
            }
        }

        const acctEl = e.target.closest("aside button, aside a, .sidebar button, .sidebar a, [data-account-settings], #accountSettingsBtn");
        if (acctEl) {
            const txt = (acctEl.textContent || "").trim().toLowerCase();
            if (acctEl.matches("[data-account-settings], #accountSettingsBtn") || txt === "account settings" || txt === "edit profile") {
                e.preventDefault();
                if (typeof window.openProfile === "function") window.openProfile();
            }
        }
    });

    const syncOfficeCircle = () => {
        const circle = $("adminOfficeAvatar") || document.querySelector(".office-avatar-circle");
        if (!circle) return;
        const name = sessionStorage.getItem("fixit_admin_name") || "Admin Office";
        const ini = (name.trim().charAt(0) || "A").toUpperCase();
        const savedPic = localStorage.getItem("fixit_office_avatar") || "";
        if (savedPic) {
            circle.innerHTML = `<img src="${esc(savedPic)}" alt="${esc(name)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        } else {
            circle.textContent = ini;
        }
    };

    syncOfficeCircle();
    window.addEventListener("authchange", syncOfficeCircle);
    window.addEventListener("storage", syncOfficeCircle);
}

document.addEventListener("click", e => {
    const trigger = e.target.closest('[data-bs-toggle="tab"], [data-bs-toggle="pill"], [data-main-nav], .nav-link[data-bs-target]');
    if (!trigger) return;

    const targetSelector = trigger.getAttribute("data-bs-target") || trigger.getAttribute("href");
    if (!targetSelector || !targetSelector.startsWith("#")) return;

    const targetPane = document.querySelector(targetSelector);
    if (!targetPane) return;

    const tabContainer = targetPane.closest(".tab-content");
    if (!tabContainer) return;

    tabContainer.querySelectorAll(":scope > .tab-pane").forEach(pane => {
        const active = pane === targetPane;
        pane.classList.toggle("active", active);
        pane.classList.toggle("show", active);
    });
});

/* ---------- Mobile bottom sheets (client) ---------- */
function initSheets() {
    const sheetEl = $("accountSheet");
    if (!sheetEl) return;

    sheetEl.addEventListener("show.bs.offcanvas", () => {
        const u = currentUser();
        if (!u) return;
        const safeName = String(u.name || "").trim();
        if ($("shAvatar")) $("shAvatar").textContent = (safeName.charAt(0) || "?").toUpperCase();
        if ($("shName")) $("shName").textContent = safeName;
        if ($("shMeta")) $("shMeta").textContent = `${String(u.role || "")} - ${String(u.idNo || "")}`;
    });

    if ($("sheetProfile")) {
        $("sheetProfile").addEventListener("click", () => {
            const openProfileFn = typeof window.openProfile === "function" ? window.openProfile : null;
            if (!window.bootstrap?.Offcanvas) {
                if (openProfileFn) openProfileFn();
                return;
            }
            sheetEl.addEventListener("hidden.bs.offcanvas", () => {
                if (openProfileFn) openProfileFn();
            }, { once: true });
            bootstrap.Offcanvas.getOrCreateInstance(sheetEl).hide();
        });
    }

    if ($("sheetLogout")) {
        $("sheetLogout").addEventListener("click", () => {
            if (window.bootstrap?.Offcanvas) {
                bootstrap.Offcanvas.getOrCreateInstance(sheetEl).hide();
            }
            if (typeof window.doLogout === "function") window.doLogout();
        });
    }
}

/* ---------- Mobile page title + client summary ---------- */
const ADMIN_TITLES = {
    "#tabClean": ["Facilities", "Facility list, daily cleaning, and schedules"],
    "#tabSupplies": ["Cleaning supplies", "Cleaning supplies, sanitation stock, and storage levels"],
    "#tabAssets": ["Assets inventory", "Office assets, equipment stock, and storage locations"],
    "#tabReports": ["Reports and analytics", "Summaries of assets, reports, and activity"],
    "#tabHistory": ["History and archive", "Activity log and archived items"],
    "#tabPersonnel": ["Personnel", "Saved office staff and coordinators"],
    "#tabTickets": ["Damage reports", "Secondary damage reports and tracking"],
    "#tabInventory": ["Inventory", "Track office inventory, equipment stock, and storage locations"]
};

const M_TITLES = {
    student: {
        "#tabCatalog": ["Dashboard", "What CampusCare is for, what's inside, and what it offers"],
        "#tabBorrow": ["Borrow & return", "Check out available assets or return borrowed items"],
        "#tabHist": ["My history", "Your borrowing records and submitted reports"],
        "#tabReports": ["Damage reports", "Secondary damage reporting on campus"]
    },
    admin: ADMIN_TITLES,
    famo: ADMIN_TITLES,
    admin_office: ADMIN_TITLES
};

function updateMobileHead(t) {
    const page = document.body.dataset.page || document.body.dataset.role || "";
    const titles = typeof M_TITLES === "object" && M_TITLES ? (M_TITLES[page] || {}) : {};
    const m = titles[t];
    if (m && $("mTitle")) {
        $("mTitle").textContent = String(m[0] ?? "");
        if ($("mSub")) $("mSub").textContent = String(m[1] ?? "");
    }
}

function initHero() {
    if (!$("heroName")) return;
    const render = () => {
        const u = currentUser();
        if (!u) return;
        const userName = String(u.name || "").trim();
        const T = Tickets.all().filter(t =>
            !t.archived &&
            isClientTicket(t) &&
            (t.idNo ? t.idNo === u.idNo : t.reporter === u.name)
        );
        if ($("heroName")) $("heroName").textContent = userName.split(" ")[0] || "there";
        if ($("heroTotal")) $("heroTotal").textContent = T.length;
        if ($("heroOpen")) $("heroOpen").textContent = T.filter(t => t.status !== "Fixed").length;
        if ($("heroFixed")) $("heroFixed").textContent = T.filter(t => t.status === "Fixed").length;
    };

    window.addEventListener("authchange", render);
    window.addEventListener("storage", render);
    document.addEventListener("shown.bs.tab", render);
    if ($("rows")) new MutationObserver(render).observe($("rows"), { childList: true });
    render();
}

function initQRIntegration() {
    const scanModalEl = $("qrScanModal");
    const itemModalEl = $("qrItemModal");
    if (!scanModalEl || !itemModalEl) return;

    let activeQrCtx = null;
    let html5Qr = null;
    let lastScanCode = "";
    let lastScanAt = 0;
    const SCAN_COOLDOWN_MS = 1500;

    const getStoreForKind = kind => {
        if (kind === "room_asset") return RoomAssets;
        if (kind === "supply") return Supplies;
        return Assets;
    };

    const defaultLocationForKind = kind => {
        if (kind === "supply") return "FAMO Storage";
        if (kind === "room_asset") return "Unassigned Room";
        return "Admin Office";
    };

    const defaultPrefixForKind = kind => {
        if (kind === "room_asset") return "RM";
        if (kind === "supply") return "SP";
        return "AST";
    };

    const itemTitleOf = (rec, kind) => {
        if (!rec) return "Unnamed Item";
        if (kind === "room_asset") {
            return String(getRoomAssetName(rec) || rec.name || rec.article || rec.id || "Unnamed Item").trim();
        }
        return String(rec.name || rec.article || recordLabelOf(rec) || rec.id || "Unnamed Item").trim();
    };

    const nextTagForStore = (store, prefix) => {
        const re = new RegExp(`^${prefix}-(\\d+)$`, "i");
        let maxNum = 0;
        store.all().forEach(a => {
            const m = String(a.tag || "").trim().match(re);
            if (!m) return;
            const n = parseInt(m[1], 10);
            if (!Number.isNaN(n) && n > maxNum) maxNum = n;
        });
        return `${prefix}-${String(maxNum + 1).padStart(3, "0")}`;
    };

    const recordMatchesScan = (rec, qrNeedle, nameNeedle) => {
        if (!rec || rec.archived) return false;
        const storedQr = String(rec.qrCode || "").trim().toLowerCase();
        const storedName = String(rec.name || rec.article || "").trim().toLowerCase();
        const storedOldProp = String(rec.oldPropNo || "").trim().toLowerCase();
        const storedNewProp = String(rec.newPropNo || "").trim().toLowerCase();
        if (qrNeedle && (
            (storedQr && storedQr === qrNeedle) ||
            (storedOldProp && storedOldProp === qrNeedle) ||
            (storedNewProp && storedNewProp === qrNeedle)
        )) return true;
        if (nameNeedle && storedName && storedName === nameNeedle) return true;
        return false;
    };

    const resolveRecordByScan = (kind, { qrCode = "", name = "" } = {}) => {
        const qrNeedle = String(qrCode || "").trim().toLowerCase();
        const nameNeedle = String(name || "").trim().toLowerCase();
        if (!qrNeedle && !nameNeedle) return null;

        const matchFn = x => recordMatchesScan(x, qrNeedle, nameNeedle);

        if (kind === "room_asset") {
            const activeRoom = typeof window.getActiveMonitoredRoom === "function"
                ? window.getActiveMonitoredRoom()
                : null;
            const activeRooms = RoomAssets.all().filter(matchFn);
            if (activeRoom) {
                const inCurrentRoom = activeRooms.find(x => roomKeyOf(x) === activeRoom.key);
                if (inCurrentRoom) return inCurrentRoom;
            }
            return activeRooms[0] || null;
        }
        if (kind === "supply") return Supplies.all().find(matchFn) || null;
        return Assets.all().find(matchFn) || null;
    };

    const resolveRecord = (kind, idOrTagOrName) => {
        const needle = String(idOrTagOrName || "").trim().toLowerCase();
        if (!needle) return null;
        const matchFn = x =>
            !x.archived && (
                String(x.id || "").toLowerCase() === needle ||
                String(x.tag || "").toLowerCase() === needle ||
                String(x.qrCode || "").trim().toLowerCase() === needle ||
                String(x.oldPropNo || "").trim().toLowerCase() === needle ||
                String(x.newPropNo || "").trim().toLowerCase() === needle ||
                String(x.name || x.article || "").trim().toLowerCase() === needle
            );

        if (kind === "room_asset") {
            const activeRoom = typeof window.getActiveMonitoredRoom === "function"
                ? window.getActiveMonitoredRoom()
                : null;
            const activeRooms = RoomAssets.all().filter(x => !x.archived);
            if (activeRoom) {
                const inCurrentRoom = activeRooms.find(x =>
                    roomKeyOf(x) === activeRoom.key && matchFn(x)
                );
                if (inCurrentRoom) return inCurrentRoom;
            }
            return activeRooms.find(matchFn) || null;
        }
        const store = kind === "supply" ? Supplies : Assets;
        return store.all().find(matchFn) || null;
    };

    const parseQrPayload = decodedText => {
        const raw = String(decodedText || "").trim();
        let kind = scanModalEl.dataset.expectedKind || (isSupplyPage() ? "supply" : "office_inv");
        let qrCode = raw;
        let parsedName = "";
        let parsedDescription = "";
        let parsedCategory = "";
        let parsedUnit = "";
        let parsedBuilding = "";
        let parsedRoom = "";
        let parsedLocation = "";
        let parsedOldPropNo = "";
        let parsedNewPropNo = "";
        let parsedSerialNo = "";
        let parsedRemarks = "";
        let parsedCondition = "";
        let parsedQty = null;

        try {
            const obj = JSON.parse(raw);
            if (obj && typeof obj === "object") {
                if (obj.kind) kind = obj.kind;
                qrCode = String(obj.qrCode || obj.code || obj.tag || obj.newPropNo || obj.oldPropNo || obj.id || raw).trim();
                parsedName = String(obj.article || obj.name || obj.itemName || obj.title || "").trim();
                parsedDescription = String(obj.description || "").trim();
                parsedCategory = String(obj.assetType || obj.category || "").trim();
                parsedUnit = String(obj.unit || "").trim();
                parsedBuilding = String(obj.building || "").trim();
                parsedRoom = String(obj.room || "").trim();
                parsedLocation = String(obj.location || "").trim();
                parsedOldPropNo = String(obj.oldPropNo || "").trim();
                parsedNewPropNo = String(obj.newPropNo || "").trim();
                parsedSerialNo = String(obj.serialNo || "").trim();
                parsedRemarks = String(obj.remarks || "").trim();
                parsedCondition = String(obj.condition || "").trim();
                if (obj.qty !== undefined && !Number.isNaN(Number(obj.qty))) {
                    parsedQty = Number(obj.qty);
                }
            }
        } catch {
            qrCode = raw;
            parsedName = "";
        }

        return {
            raw,
            kind,
            qrCode,
            code: qrCode,
            name: parsedName,
            article: parsedName,
            description: parsedDescription,
            category: parsedCategory,
            assetType: parsedCategory,
            unit: parsedUnit,
            building: parsedBuilding,
            room: parsedRoom,
            location: parsedLocation,
            oldPropNo: parsedOldPropNo,
            newPropNo: parsedNewPropNo,
            serialNo: parsedSerialNo,
            remarks: parsedRemarks,
            condition: parsedCondition,
            qty: parsedQty
        };
    };

    const showModalById = selectorOrEl => {
        if (!window.bootstrap?.Modal) return;
        const el = typeof selectorOrEl === "string" ? document.querySelector(selectorOrEl) : selectorOrEl;
        if (el) bootstrap.Modal.getOrCreateInstance(el).show();
    };

    const hideModalById = selectorOrEl => {
        if (!window.bootstrap?.Modal) return;
        const el = typeof selectorOrEl === "string" ? document.querySelector(selectorOrEl) : selectorOrEl;
        if (el) bootstrap.Modal.getOrCreateInstance(el).hide();
    };

    const openTargetModalForItem = (kind, rec) => {
        const title = itemTitleOf(rec, kind);
        if (kind === "room_asset") {
            if (typeof window.openRoomAssetEditor === "function" && rec.id) {
                window.openRoomAssetEditor(roomKeyOf(rec));
            } else {
                showModalById("#assetModal");
            }
            return;
        }

        if (kind === "office_inv") {
            if ($("invItemId")) $("invItemId").value = rec.id || "";
            if ($("invName")) $("invName").value = title;
            if ($("nCat")) $("nCat").value = rec.category || "Other";
            if ($("nQty")) $("nQty").value = rec.qty ?? 0;
            if ($("nUnit")) $("nUnit").value = rec.unit || "pcs";
            if ($("invModalT")) $("invModalT").textContent = rec.id ? "Edit item" : "Add item";
            if ($("invSave")) $("invSave").textContent = rec.id ? "Save changes" : "Save item";
            showModalById("#inventoryModal");
            return;
        }

        if ($("assetId2")) $("assetId2").value = rec.id || "";
        if ($("nName")) $("nName").value = title;
        if ($("nCat")) $("nCat").value = rec.category || "Cleaning supplies";
        if ($("nQty")) $("nQty").value = rec.qty ?? 0;
        if ($("nUnit")) $("nUnit").value = rec.unit || "pcs";
        if ($("nLoc")) $("nLoc").value = rec.location || "FAMO Storage";
        if ($("assetModalT")) $("assetModalT").textContent = rec.id ? "Edit supply" : "Add supply";
        if ($("assetSave")) $("assetSave").textContent = rec.id ? "Save changes" : "Save supply";
        showModalById("#assetModal");
    };

    const setLiveStatus = (msg, isError = false) => {
        const box = $("qrLiveStatus");
        if (!box) return;
        box.textContent = msg;
        box.classList.remove("d-none", "alert-secondary", "alert-success", "alert-danger");
        box.classList.add(isError ? "alert-danger" : "alert-success");
    };

    const openItemQrModal = (kind, id) => {
        const rec = resolveRecord(kind, id);
        if (!rec) { toast("Item not found."); return; }
        activeQrCtx = { kind, id: rec.id };

        const title = itemTitleOf(rec, kind);
        const qrValue = rec.qrCode || rec.newPropNo || rec.oldPropNo || rec.tag || rec.id || title;
        const wrap = $("qrCanvasWrap");
        if (wrap) {
            wrap.innerHTML = "";
            if (typeof QRCode !== "undefined") {
                const payload = JSON.stringify({
                    app: "campuscare",
                    kind,
                    id: rec.id,
                    tag: rec.tag || rec.id,
                    qrCode: qrValue,
                    article: title,
                    name: title,
                    newPropNo: rec.newPropNo || "",
                    oldPropNo: rec.oldPropNo || ""
                });
                new QRCode(wrap, {
                    text: payload,
                    width: 176,
                    height: 176,
                    correctLevel: QRCode.CorrectLevel.M
                });
            }
        }

        const codeLabel = rec.newPropNo || rec.tag || rec.oldPropNo || rec.id;
        if ($("qrItemTitle")) $("qrItemTitle").textContent = `${codeLabel} — QR`;
        if ($("qrItemName")) $("qrItemName").textContent = title;
        if ($("qrItemMeta")) {
            const typeLabel = rec.assetType || rec.category || "Item";
            const locLabel = kind === "room_asset"
                ? (rec.location || roomLabelOf(rec))
                : (rec.location || defaultLocationForKind(kind));
            const condSuffix = kind === "room_asset" && rec.condition ? ` • ${rec.condition}` : "";
            $("qrItemMeta").textContent = `${locLabel} • ${typeLabel}${condSuffix}`;
        }
        const qtyVal = kind === "room_asset"
            ? Number(normalizeRoomAsset(rec).available ?? rec.qty ?? 0)
            : (Number(rec.qty) || 0);
        if ($("qrItemStock")) $("qrItemStock").textContent = `Quantity: ${qtyVal} ${rec.unit || "pcs"}`;

        const canAdjustStock = kind === "office_inv" || kind === "supply";
        if ($("qrQuickStockBar")) $("qrQuickStockBar").classList.toggle("d-none", !canAdjustStock);
        if ($("qrReportDmgBtn")) $("qrReportDmgBtn").classList.toggle("d-none", kind !== "room_asset");

        showModalById(itemModalEl);
    };

    const adjustStockBy = delta => {
        if (!activeQrCtx) return;
        const { kind, id } = activeQrCtx;
        const store = getStoreForKind(kind);
        const rec = store.all().find(x => x.id === id);
        if (!rec) return;
        const nextQty = Math.max(0, (Number(rec.qty) || 0) + delta);
        store.patch(
            id,
            { qty: nextQty },
            `QR stock adjusted by ${delta > 0 ? "+" + delta : delta} (now ${nextQty} ${rec.unit || "pcs"})`
        );
        if ($("qrItemStock")) $("qrItemStock").textContent = `Quantity: ${nextQty} ${rec.unit || "pcs"}`;
        toast(`${itemTitleOf(rec, kind)}: ${nextQty} ${rec.unit || "pcs"}`);
        window.dispatchEvent(new Event("storage"));
    };

    if ($("qrDecBtn")) $("qrDecBtn").addEventListener("click", () => adjustStockBy(-1));
    if ($("qrIncBtn")) $("qrIncBtn").addEventListener("click", () => adjustStockBy(1));

    if ($("qrEditItemBtn")) {
        $("qrEditItemBtn").addEventListener("click", () => {
            if (!activeQrCtx) return;
            const { kind, id } = activeQrCtx;
            const rec = resolveRecord(kind, id);
            if (!rec) return;
            hideModalById(itemModalEl);
            openTargetModalForItem(kind, rec);
        });
    }

    if ($("qrReportDmgBtn")) {
        $("qrReportDmgBtn").addEventListener("click", () => {
            if (!activeQrCtx || activeQrCtx.kind !== "room_asset") return;
            const rec = resolveRecord("room_asset", activeQrCtx.id);
            if (!rec) return;
            hideModalById(itemModalEl);
            const rmModal = $("reportModal");
            if (!rmModal) return;
            const title = itemTitleOf(rec, "room_asset");
            rmModal.addEventListener("shown.bs.modal", () => {
                if ($("title")) $("title").value = `${title} (${rec.newPropNo || rec.tag || rec.id}) damaged`;
                if ($("building")) $("building").value = rec.building || buildingOf(rec) || "";
                if ($("location")) $("location").value = rec.location || rec.room || roomLabelOf(rec) || "";
            }, { once: true });
            showModalById(rmModal);
        });
    }

    if ($("qrPrintBtn")) {
        $("qrPrintBtn").addEventListener("click", () => {
            const wrap = $("qrCanvasWrap");
            const img = wrap ? (wrap.querySelector("img") || wrap.querySelector("canvas")) : null;
            const src = img ? (img.tagName === "IMG" ? img.src : img.toDataURL("image/png")) : "";
            const win = window.open("", "_blank", "width=340,height=420");
            if (!win) { window.print(); return; }
            const printName = $("qrItemName") ? $("qrItemName").textContent : "";
            const printMeta = $("qrItemMeta") ? $("qrItemMeta").textContent : "";
            const printTitle = $("qrItemTitle") ? $("qrItemTitle").textContent : "";
            win.document.write(`
<html><body style="font-family:sans-serif;text-align:center;padding:20px;">
<h3 style="margin:0 0 6px;">${esc(printName)}</h3>
<div style="font-size:13px;color:#555;margin-bottom:12px;">${esc(printMeta)}</div>
${src ? `<img src="${src}" width="180" height="180" alt="QR Code">` : ""}
<div style="margin-top:10px;font-family:monospace;font-weight:bold;">${esc(printTitle)}</div>
<script>window.onload=()=>{window.print();window.close();};<\/script>
</body></html>
`);
            win.document.close();
        });
    }

    document.addEventListener("click", e => {
        const qrViewBtn = e.target.closest("[data-qr-view]");
        if (qrViewBtn) {
            openItemQrModal(qrViewBtn.dataset.qrKind, qrViewBtn.dataset.qrId);
            return;
        }

        const scanTrigger = e.target.closest("[data-qr-scan]");
        if (scanTrigger) {
            const expectedKind = scanTrigger.dataset.qrScan || null;
            scanModalEl.dataset.expectedKind = expectedKind || "";
            lastScanCode = "";
            lastScanAt = 0;
            if ($("qrScanErr")) $("qrScanErr").classList.add("d-none");
            if ($("qrLiveStatus")) $("qrLiveStatus").classList.add("d-none");
            showModalById(scanModalEl);
        }
    });

    const enhanceRowsWithQr = () => {
        document.querySelectorAll("#roomMonitorRows tr").forEach(tr => {
            const delBtn = tr.querySelector("[data-rmact='del-one'], [data-rmact='restore-one']");
            const actionTd = tr.querySelector("td.text-end");
            if (delBtn && actionTd && !actionTd.querySelector("[data-qr-view]")) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn btn-sm btn-outline-dark me-1";
                btn.textContent = "QR";
                btn.dataset.qrView = "1";
                btn.dataset.qrKind = "room_asset";
                btn.dataset.qrId = delBtn.dataset.id;
                actionTd.prepend(btn);
            }
        });

        const isFamoPage = isSupplyPage();

        document.querySelectorAll("#invRows tr").forEach(tr => {
            if (isFamoPage && tr.closest("#tabInventory")) return;

            const editBtn = tr.querySelector("button[data-id]");
            const actionTd = tr.querySelector("td.text-end");
            if (editBtn && actionTd && !actionTd.querySelector("[data-qr-view]")) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn btn-sm btn-outline-dark me-1";
                btn.textContent = "QR";
                btn.dataset.qrView = "1";
                btn.dataset.qrKind = "office_inv";
                btn.dataset.qrId = editBtn.dataset.id;
                actionTd.prepend(btn);
            }
        });

        if (isFamoPage) {
            document.querySelectorAll("#assetRows tr").forEach(tr => {
                const actBtn = tr.querySelector("button[data-id]");
                const actionTd = tr.querySelector("td.text-end");
                if (actBtn && actionTd && !actionTd.querySelector("[data-qr-view]")) {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "btn btn-sm btn-outline-dark me-1";
                    btn.textContent = "QR";
                    btn.dataset.qrView = "1";
                    btn.dataset.qrKind = "supply";
                    btn.dataset.qrId = actBtn.dataset.id;
                    actionTd.prepend(btn);
                }
            });
        }
    };

    new MutationObserver(enhanceRowsWithQr).observe(document.body, { childList: true, subtree: true });
    enhanceRowsWithQr();

    const handleDecodedText = decodedText => {
        const now = Date.now();
        const info = parseQrPayload(decodedText);
        const scanKey = info.qrCode || info.name;
        if (!scanKey) return;

        if (scanKey === lastScanCode && (now - lastScanAt) < SCAN_COOLDOWN_MS) {
            return;
        }
        lastScanCode = scanKey;
        lastScanAt = now;

        if ($("qrScanErr")) $("qrScanErr").classList.add("d-none");

        const targetKind = scanModalEl.dataset.expectedKind || info.kind || (isSupplyPage() ? "supply" : "office_inv");
        const matched = resolveRecordByScan(targetKind, info);
        const store = getStoreForKind(targetKind);
        let savedRec = null;

        if (matched) {
            const currentQty = targetKind === "room_asset"
                ? Number(normalizeRoomAsset(matched).available ?? matched.qty ?? 0)
                : Number(matched.qty ?? 0);
            const nextQty = (Number.isFinite(currentQty) ? currentQty : 0) + 1;
            const patchData = targetKind === "room_asset"
                ? { qty: nextQty, available: nextQty }
                : { qty: nextQty };
            if (!matched.qrCode && info.qrCode) {
                patchData.qrCode = info.qrCode;
            }

            savedRec = store.patch(
                matched.id,
                patchData,
                `QR scanned (+1) — Quantity updated to ${nextQty} ${matched.unit || "pcs"}`
            );
        } else {
            const friendlyName =
                info.name ||
                (window.prompt(`Enter a friendly name for QR "${info.qrCode}":`, "") || "").trim() ||
                info.qrCode;

            const newTag = nextTagForStore(store, defaultPrefixForKind(targetKind));
            const newUnit = info.unit || "pcs";
            const newQty = info.qty !== null && info.qty > 0 ? info.qty : 1;

            let payload;
            if (targetKind === "room_asset") {
                const activeRoom = typeof window.getActiveMonitoredRoom === "function"
                    ? window.getActiveMonitoredRoom()
                    : null;
                const building = activeRoom ? activeRoom.building : info.building;
                const room = activeRoom ? activeRoom.room : (info.room || info.location);
                const location = activeRoom
                    ? activeRoom.label
                    : (info.location || (building && room ? `${building} - ${room}` : (room || building || "Unassigned Room")));
                const assetType = info.assetType || info.category || "Furniture";

                payload = {
                    article: friendlyName,
                    name: friendlyName,
                    description: info.description || "",
                    qrCode: info.qrCode,
                    tag: newTag,
                    assetType,
                    category: assetType,
                    oldPropNo: info.oldPropNo || "",
                    newPropNo: info.newPropNo || "",
                    serialNo: info.serialNo || "",
                    qty: newQty,
                    available: newQty,
                    broken: 0,
                    unit: newUnit,
                    building,
                    room,
                    location,
                    remarks: info.remarks || "",
                    condition: info.condition || "Serviceable"
                };
            } else if (targetKind === "supply") {
                payload = {
                    name: friendlyName,
                    article: friendlyName,
                    qrCode: info.qrCode,
                    tag: newTag,
                    category: info.category || "Cleaning supplies",
                    qty: newQty,
                    unit: newUnit,
                    location: info.location || "FAMO Storage",
                    condition: "Serviceable"
                };
            } else {
                payload = {
                    name: friendlyName,
                    article: friendlyName,
                    qrCode: info.qrCode,
                    tag: newTag,
                    category: info.category || "Other",
                    qty: newQty,
                    unit: newUnit,
                    location: info.location || "Admin Office",
                    condition: "Serviceable"
                };
            }

            savedRec = store.add(
                payload,
                `Added via QR scan — Qty: ${newQty} ${newUnit} · Location: ${payload.location} · ID No.: ${newTag}`
            );
        }

        window.dispatchEvent(new Event("storage"));

        if (savedRec) {
            const label = itemTitleOf(savedRec, targetKind);
            const idNo = savedRec.newPropNo || savedRec.tag || savedRec.id;
            const loc = targetKind === "room_asset"
                ? (savedRec.location || roomLabelOf(savedRec))
                : (savedRec.location || defaultLocationForKind(targetKind));
            const qty = targetKind === "room_asset"
                ? Number(normalizeRoomAsset(savedRec).available ?? savedRec.qty ?? 0)
                : (Number(savedRec.qty) || 0);
            const unit = savedRec.unit || "pcs";
            const updatedStr = typeof fmt === "function"
                ? fmt(savedRec.updatedAt || Date.now())
                : new Date(savedRec.updatedAt || Date.now()).toLocaleString();

            setLiveStatus(
                `${matched ? "Updated" : "Added"} "${label}" (${idNo}) -> Qty: ${qty} ${unit} · Location: ${loc} · Updated: ${updatedStr}`
            );
            toast(`${matched ? "Updated" : "Added"} ${label}: ${qty} ${unit}`);
        }
    };

    const stopScanner = async () => {
        if (html5Qr) {
            try {
                if (html5Qr.isScanning) await html5Qr.stop();
                await html5Qr.clear();
            } catch { /* ignore stop errors */ }
            html5Qr = null;
        }
    };

    scanModalEl.addEventListener("shown.bs.modal", async () => {
        if (typeof Html5Qrcode === "undefined" || !$("qrReaderBox")) return;
        await stopScanner();
        html5Qr = new Html5Qrcode("qrReaderBox");
        try {
            await html5Qr.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: { width: 200, height: 200 } },
                handleDecodedText,
                () => { }
            );
        } catch {
            if ($("qrScanErr")) {
                $("qrScanErr").textContent = "Camera unavailable on this device/connection. Use the image upload below.";
                $("qrScanErr").classList.remove("d-none");
            }
        }
    });

    scanModalEl.addEventListener("hidden.bs.modal", () => {
        stopScanner();
    });

    if ($("qrFileInput")) {
        $("qrFileInput").addEventListener("change", async e => {
            const file = e.target.files && e.target.files[0];
            e.target.value = "";
            if (!file || typeof Html5Qrcode === "undefined") return;
            const tempScanner = html5Qr || new Html5Qrcode("qrReaderBox");
            try {
                const text = await tempScanner.scanFile(file, true);
                lastScanCode = "";
                lastScanAt = 0;
                handleDecodedText(text);
            } catch {
                if ($("qrScanErr")) {
                    $("qrScanErr").textContent = "Could not read a QR code from that image.";
                    $("qrScanErr").classList.remove("d-none");
                }
            }
        });
    }
}

document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("click", e => {
        const b = e.target.closest("[data-tl]");
        if (!b || typeof showTimeline !== "function") return;
        const storeMap = {
            t: typeof Tickets !== "undefined" ? Tickets : null,
            c: typeof Cleanings !== "undefined" ? Cleanings : null,
            l: typeof Loans !== "undefined" ? Loans : null
        };
        const targetStore = storeMap[b.dataset.tl];
        if (targetStore && b.dataset.id) {
            showTimeline(targetStore, b.dataset.id);
        }
    });

    document.addEventListener("shown.bs.tab", e => {
        if (e.target.closest(".damage-subtabs, .borrow-subtabs, .history-subtabs")) return;
        const t = e.target.getAttribute("data-bs-target");
        if (!t) return;
        updateMobileHead(t);
        document.querySelectorAll("[data-main-nav]").forEach(b => {
            const on = b.getAttribute("data-bs-target") === t;
            b.classList.toggle("active", on);
            b.setAttribute("aria-selected", String(on));
        });
    });

    ["hide.bs.modal", "hide.bs.offcanvas"].forEach(ev => {
        document.addEventListener(ev, () => {
            if (document.activeElement && typeof document.activeElement.blur === "function") {
                document.activeElement.blur();
            }
        });
    });

    if (typeof initPhotoViewer === "function") initPhotoViewer();

    const p = document.body.dataset.page || document.body.dataset.role || "";
    const isAdminPage = p === "admin" || p === "famo" || p === "admin_office";
    const defaultTab = p === "student"
        ? "#tabCatalog"
        : (p === "admin_office" ? "#tabAssets" : "#tabClean");

    updateMobileHead(defaultTab);

    if (p === "student") {
        if (typeof initAuth === "function") initAuth();
        if (typeof initStudent === "function") initStudent();
        if (typeof initBorrowClient === "function") initBorrowClient();
        if (typeof initSheets === "function") initSheets();
        if (typeof initHero === "function") initHero();
        if (typeof initCancelReportModal === "function") initCancelReportModal();
    }

    if (isAdminPage) {
        if (typeof initAdminAuth === "function") initAdminAuth();
        if (typeof initAdmin === "function") initAdmin();
        if (typeof initAdminExtras === "function") initAdminExtras();
        if (typeof initBorrowApprovals === "function") initBorrowApprovals();
        if (typeof initQRIntegration === "function") initQRIntegration();
        if (typeof applyAdminTabVisibility === "function") applyAdminTabVisibility();
        if (typeof initAdminSidebarAndAvatars === "function") initAdminSidebarAndAvatars();
        if (typeof initCancelReportModal === "function") initCancelReportModal();

        const currentActiveTab =
            document.querySelector("#adminTabs .nav-link.active")?.getAttribute("data-bs-target") || defaultTab;
        document.dispatchEvent(new CustomEvent("shown.bs.tab", {
            bubbles: true,
            detail: { target: currentActiveTab }
        }));
        const activeTabEl = document.querySelector(`#adminTabs [data-bs-target="${currentActiveTab}"]`);
        if (activeTabEl) {
            activeTabEl.dispatchEvent(new Event("shown.bs.tab", { bubbles: true }));
        }
        window.dispatchEvent(new Event("loanschange"));
    }
});