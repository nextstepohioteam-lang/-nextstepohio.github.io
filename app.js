// Next Step Dublin — page logic. You normally don't need to edit this file.
// To add listings or change the site name, edit listings.js instead.

(function () {
  const state = { type: "all", search: "", age: "", region: "", major: "", category: "", city: "", paidOnly: false };
  const $ = (sel) => document.querySelector(sel);

  const TYPE_LABEL = { job: "💼 Job", internship: "📈 Internship", volunteer: "🤝 Volunteer" };

  // Escape text so listing content can't break the page
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");

  // ---- Fill in site settings ----
  document.querySelectorAll("[data-site]").forEach((el) => {
    const key = el.dataset.site;
    if (SITE[key]) el.textContent = SITE[key];
  });
  document.title = `${SITE.name} — Teen Jobs, Internships & Volunteering`;
  document.querySelectorAll("[data-site-email]").forEach((a) => {
    a.href = `mailto:${SITE.contactEmail}`;
    a.textContent = SITE.contactEmail;
  });
  // ---- "Post an opportunity" ----
  const useBuiltInForm = !SITE.employerFormUrl;
  const postForm = $("#post-form");
  postForm.action = `https://formsubmit.co/${SITE.contactEmail}`;
  $("#post-next").value = location.href.split("?")[0].split("#")[0] + "?posted=1#employers";
  function openPostForm(e) {
    if (!useBuiltInForm) return; // follow the Google Form link instead
    e.preventDefault();
    showPostView("form");
    $("#post-dialog").showModal();
  }
  if (useBuiltInForm) {
    $("#employer-link").href = "#post";
  } else {
    $("#employer-link").href = SITE.employerFormUrl;
    $("#employer-link").target = "_blank";
  }
  $("#employer-link").addEventListener("click", openPostForm);
  $("#post-close").onclick = () => $("#post-dialog").close();
  document.querySelectorAll("[data-close-post]").forEach((b) => (b.onclick = () => $("#post-dialog").close()));

  function showPostView(which) {
    postForm.hidden = which !== "form";
    $("#post-done").hidden = which !== "done";
    $("#post-backup").hidden = which !== "backup";
    $("#post-dialog").scrollTop = 0;
  }

  function answersAsText() {
    const lines = [];
    new FormData(postForm).forEach((value, key) => {
      if (key.startsWith("_") || !String(value).trim()) return;
      lines.push(`${key === "email" ? "Work email" : key}: ${value}`);
    });
    return lines.join("\n");
  }

  function showBackup() {
    const subject = "New opportunity for Next Step Ohio";
    const body = "Hi Next Step Ohio team,\n\nWe'd like to post this opportunity:\n\n" + answersAsText() + "\n\nThank you!";
    $("#post-backup-text").value = body;
    $("#post-gmail").href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SITE.contactEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    $("#post-mailto").href = `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    showPostView("backup");
  }

  $("#post-copy").addEventListener("click", async () => {
    const text = $("#post-backup-text").value;
    try { await navigator.clipboard.writeText(text); }
    catch { $("#post-backup-text").select(); document.execCommand && document.execCommand("copy"); }
    $("#post-copied").hidden = false;
  });

  postForm.addEventListener("submit", async (e) => {
    if (!useBuiltInForm) return;
    e.preventDefault();
    const btn = $("#post-submit");
    $("#post-error").hidden = true;
    // Spam trap: bots fill hidden fields; pretend it worked.
    if (postForm.elements["_honey"].value) { showPostView("done"); return; }
    btn.disabled = true; btn.textContent = "Sending…";
    const data = {};
    new FormData(postForm).forEach((v, k) => { if (k !== "_next" && k !== "_honey") data[k] = v; });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${SITE.contactEmail}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(data),
        signal: ctrl.signal
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && String(out.success) === "true") showPostView("done");
      else showBackup();
    } catch {
      showBackup();
    } finally {
      clearTimeout(timer);
      btn.disabled = false; btn.textContent = "Send for review →";
    }
  });
  $("#post-dialog").addEventListener("click", (e) => { if (e.target.id === "post-dialog") e.target.close(); });
  if (new URLSearchParams(location.search).get("posted") === "1") $("#posted-note").hidden = false;
  document.querySelectorAll("[data-site-email-text]").forEach((el) => (el.textContent = SITE.contactEmail));

  // ---- Stats ----
  $("#stat-total").textContent = LISTINGS.length;
  const newCount = LISTINGS.filter(isNew).length;
  if (newCount) $("#stat-new").textContent = `${newCount} added in the last 2 weeks`;
  $("#stat-orgs").textContent = new Set(LISTINGS.map((l) => l.org)).size;

  // ---- Build dropdowns from the data ----
  const fillSelect = (id, values) => {
    const sel = $(id);
    [...new Set(values)].filter(Boolean).sort().forEach((v) => {
      const o = document.createElement("option");
      o.value = o.textContent = v;
      sel.appendChild(o);
    });
  };
  const regionsWithListings = new Set(LISTINGS.map((l) => l.region));
  [...$("#region").options].forEach((o) => { if (o.value && !regionsWithListings.has(o.value)) o.textContent += " (coming soon)"; });
  fillSelect("#major", LISTINGS.flatMap((l) => l.majors || []));
  fillSelect("#category", LISTINGS.map((l) => l.category));
  fillSelect("#city", LISTINGS.map((l) => l.city));

  // ---- Filtering ----
  function matches(l) {
    if (state.type !== "all" && l.type !== state.type) return false;
    if (state.region && l.region !== state.region && l.region !== "Statewide") return false;
    if (state.major && !(l.majors || []).includes(state.major)) return false;
    if (state.category && l.category !== state.category) return false;
    if (state.city && l.city !== state.city) return false;
    if (state.paidOnly && !l.paid) return false;
    if (state.age && l.minAge != null && Number(state.age) < l.minAge) return false;
    if (state.search) {
      const hay = [l.title, l.org, l.description, l.category, l.city, l.region, l.hours, ...(l.majors || [])].join(" ").toLowerCase();
      if (!state.search.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function deadlineInfo(l) {
    if (!l.deadline) return null;
    const [y, m, d] = l.deadline.split("-").map(Number);
    const due = new Date(y, m - 1, d);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((due - today) / 86400000);
    const label = due.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (days < 0) return { text: "Deadline passed", cls: "past" };
    return { text: days <= 14 ? `⏰ ${days} day${days === 1 ? "" : "s"} left` : `Apply by ${label}`, cls: days <= 14 ? "soon" : "" };
  }

  function isNew(l) {
    if (!l.added) return false;
    const [y, m, d] = l.added.split("-").map(Number);
    const days = (new Date() - new Date(y, m - 1, d)) / 86400000;
    return days >= 0 && days <= 14;
  }

  function ageText(l) {
    if (l.minAge != null) return `Ages ${l.minAge}+`;
    return l.ageNote ? "Age rules vary" : "Age not stated";
  }

  function render() {
    const list = LISTINGS.map((l, i) => ({ ...l, _i: i })).filter(matches)
      .sort((a, b) => (b.added || "").localeCompare(a.added || ""));
    const out = $("#results");
    $("#result-count").textContent = `${list.length} ${list.length === 1 ? "opportunity" : "opportunities"}`;

    if (!list.length) {
      const typeWord = state.type === "all" ? "opportunities" : state.type === "job" ? "jobs" : state.type === "internship" ? "internships" : "volunteer spots";
      out.innerHTML = `
        <div class="empty">
          <h3>No ${typeWord} match yet</h3>
          <p>${state.type === "job" || state.type === "internship"
            ? "We're adding local businesses now. Check back soon, or tell an employer you know about us!"
            : "Try removing a filter or searching something different."}</p>
          <a class="btn btn-accent post-open" href="${SITE.employerFormUrl ? esc(SITE.employerFormUrl) : "#post"}"${SITE.employerFormUrl ? ' target="_blank" rel="noopener"' : ""}>Know a place that's hiring? Send it in →</a>
        </div>`;
      return;
    }

    out.innerHTML = list.map((l) => `
      <button class="card ${esc(l.type)}" data-i="${l._i}">
        ${isNew(l) ? `<span class="new-tag">New</span>` : ""}
        <h3>${esc(l.title)}</h3>
        <p class="org">${esc(l.org)} · ${esc(l.city)}</p>
        <p class="desc">${esc(l.description)}</p>
        ${(l.majors || []).length ? `<p class="majors"><span>Majors:</span> ${l.majors.map(esc).join(" · ")}</p>` : ""}
        <div class="badges">
          <span class="badge type-${esc(l.type)}">${TYPE_LABEL[l.type] || esc(l.type)}</span>
          <span class="badge">${esc(ageText(l))}</span>
          <span class="badge">${l.paid ? esc(l.pay || "Paid") : "Unpaid"}</span>
          ${safeUrl(l.link) ? `<span class="badge signup">✓ Online sign-up</span>` : ""}
          ${deadlineInfo(l) ? `<span class="badge deadline ${deadlineInfo(l).cls}">${esc(deadlineInfo(l).text)}</span>` : ""}
        </div>
      </button>`).join("");
  }

  // ---- Detail popup ----
  function openDetail(i) {
    const l = LISTINGS[i];
    const link = safeUrl(l.link);
    const host = link ? new URL(link).hostname.replace(/^www\./, "") : "";
    const ways = [
      l.contactEmail && `<li>Questions? Email <a href="mailto:${esc(l.contactEmail)}?subject=${encodeURIComponent("Teen volunteer/job inquiry: " + l.title)}">${esc(l.contactEmail)}</a></li>`,
      l.contactPhone && `<li>Or call <a href="tel:${esc(l.contactPhone.replace(/[^\d+]/g, ""))}">${esc(l.contactPhone)}</a></li>`
    ].filter(Boolean).join("");
    const dl = deadlineInfo(l);

    $("#detail-body").innerHTML = `
      <button class="close" aria-label="Close">×</button>
      <span class="badge type-${esc(l.type)}">${TYPE_LABEL[l.type] || esc(l.type)}</span>
      <h2>${esc(l.title)}</h2>
      <p class="org">${esc(l.org)} · ${esc(l.city)}</p>
      <p>${esc(l.description)}</p>
      <dl class="facts">
        <dt>Where</dt><dd>${esc(l.city)}${l.region && l.region !== l.city ? ` · ${esc(l.region)}` : ""}</dd>
        <dt>Age</dt><dd>${esc(ageText(l))}${l.ageNote ? ` — ${esc(l.ageNote)}` : ""}</dd>
        <dt>Pay</dt><dd>${l.paid ? esc(l.pay || "Paid") : "Unpaid (counts toward volunteer hours)"}</dd>
        <dt>When</dt><dd>${esc(l.hours || "Ask the organization")}</dd>
        ${l.deadline ? `<dt>Deadline</dt><dd>${esc(new Date(l.deadline + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }))}</dd>` : ""}
        ${(l.majors || []).length ? `<dt>Majors</dt><dd><div class="major-chips">${l.majors.map((m) => `<span class="major-chip">${esc(m)}</span>`).join("")}</div></dd>` : ""}
        <dt>Category</dt><dd>${esc(l.category)}</dd>
      </dl>
      <div class="apply">
        <h3>How to sign up</h3>
        ${dl ? `<p class="due ${dl.cls}">${esc(dl.text)}${dl.cls !== "past" ? "" : " — check their site for the next round"}</p>` : ""}
        ${link
          ? `<a class="btn btn-accent signup-btn" href="${esc(link)}" target="_blank" rel="noopener">Sign up on their website →</a>
             <p class="host">Opens ${esc(host)}</p>`
          : `<p>This organization takes sign-ups by email or phone.</p>`}
        ${ways ? `<ul>${ways}</ul>` : ""}
      </div>
      ${l.source ? `<p class="source">Source: ${esc(l.source)}. Please confirm details with the organization.</p>` : ""}`;
    $("#detail-body .close").onclick = () => $("#detail").close();
    $("#detail").showModal();
  }

  // ---- Events ----
  document.querySelectorAll(".tab").forEach((btn) => btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.type = btn.dataset.type;
    render();
  }));
  $("#search").addEventListener("input", (e) => { state.search = e.target.value.trim().toLowerCase(); render(); });
  $("#age").addEventListener("change", (e) => { state.age = e.target.value; render(); });
  $("#region").addEventListener("change", (e) => { state.region = e.target.value; render(); });
  $("#major").addEventListener("change", (e) => { state.major = e.target.value; render(); });
  $("#category").addEventListener("change", (e) => { state.category = e.target.value; render(); });
  $("#city").addEventListener("change", (e) => { state.city = e.target.value; render(); });
  $("#paid").addEventListener("change", (e) => { state.paidOnly = e.target.checked; render(); });
  $("#results").addEventListener("click", (e) => {
    if (e.target.closest(".post-open")) { openPostForm(e); return; }
    const card = e.target.closest(".card");
    if (card) openDetail(Number(card.dataset.i));
  });
  $("#detail").addEventListener("click", (e) => { if (e.target.id === "detail") e.target.close(); });

  render();
})();
