/* MatchLens — Concept 01 prototype interactions */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const app = $("#app");
  const stage = $("#stage");
  const transport = $("#transport");
  const deck = $("#deck");
  const board = $("#board");
  const replay = $("#replay");
  const video = $("#video");
  const lensBtn = $("#lens");
  const pinBtn = $("#pin");
  const ticker = $("#ticker");
  const theaterExit = $("#theater-exit");
  const replayPause = $("#replay-pause");

  const mobile = window.matchMedia("(max-width: 760px)");

  let pinned = false;
  let recedeTimer = 0;
  let wasPlaying = true;
  let replayPaused = false;

  /* ---------- layout: keep the deck flush with the player ---------- */

  function layoutDeck() {
    if (mobile.matches) {
      deck.style.removeProperty("--deck-left");
      deck.style.removeProperty("--deck-width");
      deck.style.removeProperty("--deck-bottom");
      return;
    }
    const sr = stage.getBoundingClientRect();
    const tr = transport.getBoundingClientRect();
    deck.style.setProperty("--deck-left", `${Math.round(sr.left)}px`);
    deck.style.setProperty("--deck-width", `${Math.round(sr.width)}px`);
    deck.style.setProperty("--deck-bottom", `${Math.round(window.innerHeight - tr.top)}px`);
  }

  window.addEventListener("resize", () => {
    layoutDeck();
    if (mobile.matches) deck.classList.remove("counting");
  });

  /* ---------- lens ---------- */

  function setTab(tab) {
    deck.dataset.tab = tab;
    $$(".tab", deck).forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", String(on));
    });
    $$(".pane", deck).forEach((p) => { p.hidden = p.dataset.pane !== tab; });
  }

  function startRecede() {
    window.clearTimeout(recedeTimer);
    deck.classList.remove("counting");
    if (document.body.dataset.lens !== "open" || pinned) return;
    if (deck.dataset.tab !== "now") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    void deck.offsetWidth;
    deck.classList.add("counting");
    recedeTimer = window.setTimeout(() => {
      if (document.body.dataset.lens === "open" && !pinned && deck.dataset.tab === "now") {
        closeLens();
        ticker.animate(
          [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }],
          { duration: 900, easing: "ease-out" }
        );
      }
    }, 26000);
  }

  function openLens(tab = "now") {
    document.body.dataset.lens = "open";
    deck.setAttribute("aria-hidden", "false");
    setTab(tab);
    layoutDeck();
    startRecede();
    markDemo(tab === "catchup" ? "catchup" : "insight");
  }

  function closeLens() {
    document.body.dataset.lens = "closed";
    deck.setAttribute("aria-hidden", "true");
    window.clearTimeout(recedeTimer);
    deck.classList.remove("counting");
    markDemo("watch");
  }

  function toggleLens(tab = "now") {
    if (document.body.dataset.lens === "open") closeLens();
    else openLens(tab);
  }

  function togglePin() {
    pinned = !pinned;
    deck.classList.toggle("is-pinned", pinned);
    pinBtn.setAttribute("aria-pressed", String(pinned));
    pinBtn.innerHTML = pinned
      ? '<span class="pin-dot"></span>Pinned'
      : '<span class="pin-dot"></span>Keep open';
    if (pinned) {
      window.clearTimeout(recedeTimer);
      deck.classList.remove("counting");
    } else {
      startRecede();
    }
  }

  $$(".tab", deck).forEach((b) => b.addEventListener("click", () => {
    setTab(b.dataset.tab);
    startRecede();
    markDemo(b.dataset.tab === "catchup" ? "catchup" : "insight");
  }));

  lensBtn.addEventListener("click", () => openLens("now"));
  $("#ticker-open").addEventListener("click", () => openLens("now"));
  $("#ticker-catchup").addEventListener("click", (e) => { e.stopPropagation(); openLens("catchup"); });
  ticker.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    openLens("now");
  });
  $("#deck-close").addEventListener("click", closeLens);
  pinBtn.addEventListener("click", togglePin);
  mobile.addEventListener("change", layoutDeck);

  /* ---------- analysis board ---------- */

  function openBoard() {
    board.classList.add("open");
    board.setAttribute("aria-hidden", "false");
    document.body.classList.add("board-open");
    window.clearTimeout(recedeTimer);
    deck.classList.remove("counting");
    markDemo("board");
    window.setTimeout(() => $("#board-close").focus({ preventScroll: true }), 80);
  }

  function closeBoard(all) {
    board.classList.remove("open");
    board.setAttribute("aria-hidden", "true");
    document.body.classList.remove("board-open");
    if (all) {
      closeLens();
      window.setTimeout(() => lensBtn.focus({ preventScroll: true }), 40);
    } else if (document.body.dataset.lens === "open") {
      startRecede();
    }
  }

  $("#board-open").addEventListener("click", openBoard);
  $("#now-h2h").addEventListener("click", openBoard);
  $("#board-close").addEventListener("click", () => closeBoard(true));
  $("#board-live").addEventListener("click", () => closeBoard(true));

  /* ---------- replay ---------- */

  function setPlayingUI(playing) {
    const pause = $("#play .i-pause");
    const play = $("#play .i-play");
    pause.hidden = !playing;
    play.hidden = playing;
    $("#play").setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function setVideoPlaying(playing) {
    wasPlaying = playing;
    if (playing) {
      video.play().catch(() => setPlayingUI(false));
      setPlayingUI(true);
    } else {
      video.pause();
      setPlayingUI(false);
    }
  }

  function openReplay(key) {
    if (document.body.dataset.lens === "open") closeLens();
    const is132 = key === "13.4";
    $("#replay-title").innerHTML = is132
      ? "13.4 &middot; Gaikwad stumped"
      : "15.2 &middot; Six over long-on";
    $("#replay-desc").textContent = is132
      ? "Rashid Khan to Ruturaj Gaikwad — beaten in flight, Jurel completes the stumping. CSK 145/4."
      : "Rashid Khan to Shivam Dube — picked over long-on. CSK 163/4, need 50 off 28.";
    $("#replay-time").textContent = is132 ? "13.4" : "15.2";

    replay.classList.remove("open", "paused");
    void replay.offsetWidth;
    replay.classList.add("open");
    replay.setAttribute("aria-hidden", "false");
    stage.classList.add("replaying");
    replayPaused = false;
    replayPause.textContent = "Pause replay";
    wasPlaying = !video.paused;
    video.pause();
    setPlayingUI(false);
    markDemo("replay");
  }

  function closeReplay() {
    replay.classList.remove("open", "paused");
    replay.setAttribute("aria-hidden", "true");
    stage.classList.remove("replaying");
    replayPaused = false;
    if (wasPlaying) {
      video.play().catch(() => {});
      setPlayingUI(true);
    }
    lensBtn.focus({ preventScroll: true });
  }

  $$("[data-replay]").forEach((b) => b.addEventListener("click", () => openReplay(b.dataset.replay)));
  $("#replay-return").addEventListener("click", closeReplay);
  replayPause.addEventListener("click", () => {
    replayPaused = !replayPaused;
    replay.classList.toggle("paused", replayPaused);
    replayPause.textContent = replayPaused ? "Resume replay" : "Pause replay";
  });

  /* ---------- video ---------- */

  video.addEventListener("error", () => stage.classList.add("no-video"));
  video.addEventListener("loadeddata", () => stage.classList.remove("no-video"));
  video.play().catch(() => setPlayingUI(false));

  $("#play").addEventListener("click", () => setVideoPlaying(video.paused));
  $("#mute").addEventListener("click", () => { video.muted = !video.muted; });

  /* ---------- fullscreen / theater ---------- */

  function isFull() { return Boolean(document.fullscreenElement); }

  async function toggleFullscreen() {
    if (isFull()) { document.exitFullscreen().catch(() => {}); return; }
    if (app.classList.contains("theater")) { exitTheater(); return; }
    try {
      await app.requestFullscreen({ navigationUI: "hide" });
    } catch {
      enterTheater();
    }
    window.setTimeout(layoutDeck, 120);
  }

  function enterTheater() {
    app.classList.add("theater");
    document.body.classList.add("theater");
    theaterExit.hidden = false;
    window.setTimeout(layoutDeck, 60);
  }

  function exitTheater() {
    app.classList.remove("theater");
    document.body.classList.remove("theater");
    theaterExit.hidden = true;
    layoutDeck();
  }

  document.addEventListener("fullscreenchange", () => {
    if (!isFull()) exitTheater();
    window.setTimeout(layoutDeck, 80);
  });

  $("#btn-fs").addEventListener("click", toggleFullscreen);
  $("#fs2").addEventListener("click", toggleFullscreen);
  $("#demo-fs").addEventListener("click", toggleFullscreen);
  theaterExit.addEventListener("click", exitTheater);

  /* ---------- demo controls ---------- */

  const demo = $("#demo");
  $("#demo-toggle").addEventListener("click", () => demo.classList.toggle("open"));

  function markDemo(state) {
    $$(".demo-chips [data-state]").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.state === state);
    });
  }

  $$(".demo-chips [data-state]").forEach((b) => {
    b.addEventListener("click", () => {
      const s = b.dataset.state;
      if (s === "watch") { closeReplay(); closeBoard(false); closeLens(); }
      if (s === "insight") { closeReplay(); closeBoard(false); openLens("now"); }
      if (s === "catchup") { closeReplay(); closeBoard(false); openLens("catchup"); }
      if (s === "board") { closeReplay(); openBoard(); }
      demo.classList.remove("open");
    });
  });

  function openSized(w, h, name) {
    const left = Math.max(0, Math.round((window.screen.availWidth - w) / 2));
    const top = Math.max(0, Math.round((window.screen.availHeight - h) / 2));
    window.open(location.href, name, `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
  }
  $("#demo-phone").addEventListener("click", () => openSized(390, 844, "matchlens-phone"));
  $("#demo-land").addEventListener("click", () => openSized(780, 390, "matchlens-landscape"));

  /* ---------- keyboard ---------- */

  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.key === "Escape") {
      if (app.classList.contains("theater")) { exitTheater(); return; }
      if (replay.classList.contains("open")) { closeReplay(); return; }
      if (board.classList.contains("open")) { closeBoard(false); return; }
      if (document.body.dataset.lens === "open") { closeLens(); return; }
    }
    if (e.key === "c" || e.key === "C") { toggleLens("now"); }
    if (e.key === "f" || e.key === "F") { toggleFullscreen(); }
    if (e.key === "Escape" && demo.classList.contains("open")) demo.classList.remove("open");
  });

  document.addEventListener("click", (e) => {
    if (!demo.contains(e.target)) demo.classList.remove("open");
  });

  /* ---------- init ---------- */

  layoutDeck();
  setTab("now");
  window.addEventListener("load", layoutDeck);
  window.setTimeout(layoutDeck, 300);
})();
