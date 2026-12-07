/* MatchLens — Concept 02 prototype interactions */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const app = $("#app");
  const player = $("#player");
  const room = $("#room");
  const video = $("#video");
  const lens = $("#lens");
  const moment = $("#moment");
  const pipReplay = $("#pip-replay");
  const deeper = $("#deeper");
  const deeperToggle = $("#deeper-toggle");
  const theaterExit = $("#theater-exit");

  const COPY = {
    insight: {
      title: "Fifty off twenty-eight, and the best bowler still has four balls.",
      lede: "CSK are ahead of the rate and behind the game. Rashid Khan has four balls left in this over, and the last twelve he bowled to Dube cost nine runs and took a wicket.",
      demo: "insight"
    },
    catchup: {
      title: "You missed 24 balls, one wicket, and the shape of the chase.",
      lede: "Since you last checked at 12.0, CSK lost Gaikwad, scored 18 without him, and handed the 16th over back to Rashid.",
      demo: "catchup"
    }
  };

  let story = "insight";
  let lastTrigger = null;
  let wasPlaying = true;

  /* ---------- story tabs ---------- */

  function setStory(next, opts = {}) {
    story = next;
    $$(".story-switch button").forEach((b) => {
      const on = b.dataset.story === next;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
    });
    $$("[data-story-pane]").forEach((p) => { p.hidden = p.dataset.storyPane !== next; });
    $("#room-title").textContent = COPY[next].title;
    $("#room-lede").textContent = COPY[next].lede;
    if (!opts.silent) markDemo(COPY[next].demo);
    if (opts.scroll !== false) room.scrollTo({ top: 0, behavior: "smooth" });
  }

  $$(".story-switch button").forEach((b) => {
    b.addEventListener("click", () => setStory(b.dataset.story));
  });

  /* ---------- room ---------- */

  function openRoom(next = "insight") {
    document.body.dataset.room = "open";
    room.setAttribute("aria-hidden", "false");
    $(".roombar").setAttribute("aria-hidden", "false");
    setStory(next, { silent: true, scroll: false });
    markDemo(next);
    if (document.body.dataset.moment === "open") closeMoment();
    window.setTimeout(() => room.scrollTo({ top: 0 }), 40);
  }

  function closeRoom() {
    closeMoment();
    stopReplay();
    document.body.dataset.room = "closed";
    room.setAttribute("aria-hidden", "true");
    $(".roombar").setAttribute("aria-hidden", "true");
    markDemo("watch");
    window.setTimeout(() => lens.focus({ preventScroll: true }), 320);
  }

  lens.addEventListener("click", () => openRoom("insight"));
  $("#back").addEventListener("click", closeRoom);
  $("#pip-expand").addEventListener("click", closeRoom);

  /* ---------- moment ---------- */

  function openMoment(trigger) {
    lastTrigger = trigger || null;
    document.body.dataset.moment = "open";
    moment.setAttribute("aria-hidden", "false");
    window.setTimeout(() => $("#moment-close").focus({ preventScroll: true }), 60);
  }

  function closeMoment() {
    if (document.body.dataset.moment !== "open") return;
    document.body.dataset.moment = "closed";
    moment.setAttribute("aria-hidden", "true");
    if (lastTrigger) {
      const trigger = lastTrigger;
      lastTrigger = null;
      window.setTimeout(() => trigger.focus({ preventScroll: true }), 40);
    }
  }

  $$("[data-moment]").forEach((b) => b.addEventListener("click", () => openMoment(b)));
  $("#moment-close").addEventListener("click", closeMoment);
  $("#moment-back").addEventListener("click", closeMoment);
  $("#moment-replay").addEventListener("click", () => startReplay("13.4"));

  /* ---------- replay in the monitor ---------- */

  function startReplay(key) {
    $("#pip-replay-title").innerHTML = key === "13.4"
      ? "13.4 &middot; Gaikwad stumped"
      : "15.2 &middot; Six over long-on";
    wasPlaying = !video.paused;
    video.pause();
    closeMoment();
    document.body.dataset.replay = "on";
    pipReplay.setAttribute("aria-hidden", "false");
    player.classList.add("replaying");
    markDemo("detail");
  }

  function stopReplay() {
    if (document.body.dataset.replay !== "on") return;
    document.body.dataset.replay = "off";
    pipReplay.setAttribute("aria-hidden", "true");
    player.classList.remove("replaying");
    if (wasPlaying) {
      video.play().catch(() => {});
      setPlayingUI(true);
    }
  }

  $("#replay-return").addEventListener("click", stopReplay);

  /* ---------- deeper ---------- */

  function setDeeper(open, scroll = false) {
    deeper.hidden = !open;
    deeperToggle.setAttribute("aria-expanded", String(open));
    if (open && scroll) {
      window.setTimeout(() => deeperToggle.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  deeperToggle.addEventListener("click", () => {
    const open = deeper.hidden;
    setDeeper(open);
    if (open) window.setTimeout(() => deeper.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  });

  $$(".deeper-tabs button").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".deeper-tabs button").forEach((x) => {
        const on = x === b;
        x.classList.toggle("on", on);
        x.setAttribute("aria-selected", String(on));
      });
      $$(".deeper-pane").forEach((p) => { p.hidden = p.dataset.dpane !== b.dataset.dtab; });
    });
  });

  /* ---------- video ---------- */

  function setPlayingUI(playing) {
    $("#play .i-pause").hidden = !playing;
    $("#play .i-play").hidden = playing;
    $("#play").setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  video.addEventListener("error", () => player.classList.add("no-video"));
  video.addEventListener("loadeddata", () => player.classList.remove("no-video"));
  video.play().catch(() => setPlayingUI(false));

  $("#play").addEventListener("click", () => {
    if (video.paused) {
      video.play().catch(() => {});
      setPlayingUI(true);
      wasPlaying = true;
    } else {
      video.pause();
      setPlayingUI(false);
    }
  });
  $("#mute").addEventListener("click", () => { video.muted = !video.muted; });

  /* ---------- fullscreen ---------- */

  function isFull() { return Boolean(document.fullscreenElement); }

  async function toggleFullscreen() {
    if (isFull()) { document.exitFullscreen().catch(() => {}); return; }
    if (app.classList.contains("theater")) { exitTheater(); return; }
    try {
      await app.requestFullscreen({ navigationUI: "hide" });
    } catch {
      enterTheater();
    }
  }

  function enterTheater() {
    app.classList.add("theater");
    document.body.classList.add("theater");
    theaterExit.hidden = false;
  }

  function exitTheater() {
    app.classList.remove("theater");
    document.body.classList.remove("theater");
    theaterExit.hidden = true;
  }

  document.addEventListener("fullscreenchange", () => {
    if (!isFull()) exitTheater();
  });

  $("#fs").addEventListener("click", toggleFullscreen);
  $("#demo-fs").addEventListener("click", toggleFullscreen);
  theaterExit.addEventListener("click", exitTheater);

  /* ---------- demo ---------- */

  const demo = $("#demo");
  $("#demo-toggle").addEventListener("click", () => demo.classList.toggle("open"));

  function markDemo(state) {
    $$(".demo-chips [data-state]").forEach((b) => b.classList.toggle("is-on", b.dataset.state === state));
  }

  $$(".demo-chips [data-state]").forEach((b) => {
    b.addEventListener("click", () => {
      const s = b.dataset.state;
      if (s === "watch") closeRoom();
      if (s === "insight") { openRoom("insight"); setDeeper(false); }
      if (s === "catchup") { openRoom("catchup"); setDeeper(false); }
      if (s === "detail") { openRoom("insight"); setDeeper(false); openMoment(b); }
      if (s === "deeper") { openRoom("insight"); setDeeper(true); window.setTimeout(() => deeper.scrollIntoView({ behavior: "smooth", block: "start" }), 300); }
      markDemo(s);
      demo.classList.remove("open");
    });
  });

  function openSized(w, h, name) {
    const left = Math.max(0, Math.round((window.screen.availWidth - w) / 2));
    const top = Math.max(0, Math.round((window.screen.availHeight - h) / 2));
    window.open(location.href, name, `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
  }
  $("#demo-phone").addEventListener("click", () => openSized(390, 844, "matchlens-phone-2"));
  $("#demo-land").addEventListener("click", () => openSized(780, 390, "matchlens-landscape-2"));

  /* ---------- keyboard ---------- */

  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.key === "Escape") {
      if (app.classList.contains("theater")) { exitTheater(); return; }
      if (document.body.dataset.moment === "open") { closeMoment(); return; }
      if (document.body.dataset.replay === "on") { stopReplay(); return; }
      if (document.body.dataset.room === "open") { closeRoom(); return; }
    }
    if (e.key === "c" || e.key === "C") {
      if (document.body.dataset.room === "open") closeRoom();
      else openRoom("insight");
    }
  });

  document.addEventListener("click", (e) => {
    if (!demo.contains(e.target)) demo.classList.remove("open");
  });

  /* ---------- init ---------- */

  setStory("insight", { silent: true, scroll: false });
  markDemo("watch");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.body.dataset.replay = "off";
  }
})();
