(function () {
  const logic = window.SongListLogic;
  const search = document.getElementById("song-search");
  const grid = document.getElementById("song-grid");
  const status = document.getElementById("song-status");
  const stage = document.getElementById("song-stage");
  const pause = document.getElementById("song-pause");
  const count = document.getElementById("song-count");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let songs = [];
  let paused = false;

  function syncPlayback() {
    grid.style.animationPlayState = paused || document.hidden ? "paused" : "running";
    pause.textContent = paused ? "继续滚动" : "暂停滚动";
    pause.classList.toggle("is-paused", paused);
    const scrolling = grid.classList.contains("is-marquee") && !reduceMotion.matches;
    stage.classList.toggle("is-scrolling", scrolling);
    pause.hidden = !scrolling;
  }

  function renderItem(song, copy) {
    const el = document.createElement("div");
    el.className = copy ? "song song-copy" : "song";
    el.style.gridColumnEnd = "span " + logic.columnSpan(song.name);
    el.textContent = song.name;
    const singers = song.singers.join(", ");
    if (singers) {
      const singer = document.createElement("span");
      singer.className = "singer";
      singer.textContent = singers;
      el.appendChild(singer);
    }
    if (copy) el.setAttribute("aria-hidden", "true");
    el.title = singers ? song.name + " — " + singers : song.name;
    el.dataset.songId = copy ? song.id + "-copy" : song.id;
    return el;
  }

  function render() {
    const query = search.value;
    const searching = query.trim().length > 0;
    const visible = logic.filterSongs(songs, query);
    const marquee = !searching && visible.length > 0;
    grid.replaceChildren();
    grid.classList.toggle("is-marquee", marquee);
    if (marquee) {
      grid.style.animation = "";
      grid.style.transform = "";
    } else {
      grid.style.animation = "none";
      grid.style.transform = "none";
    }
    stage.scrollTop = 0;
    syncPlayback();
    count.textContent = !songs.length ? "" : searching ? visible.length + " / " + songs.length + " 首" : songs.length + " 首";
    if (!songs.length) {
      status.hidden = false;
      status.textContent = "歌单还是空的";
      return;
    }
    if (!visible.length) {
      status.hidden = false;
      status.textContent = "没有匹配的歌，换个歌名或歌手试试";
      return;
    }
    status.hidden = true;
    for (const song of visible) grid.appendChild(renderItem(song, false));
    if (!searching) {
      for (const song of visible) grid.appendChild(renderItem(song, true));
    }
  }

  const zoomScale = 1.6;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  function placeZoom(song) {
    if (!finePointer.matches || !grid.classList.contains("is-marquee")) return;
    const previous = song.style.transform;
    song.style.transform = "none";
    const rect = song.getBoundingClientRect();
    song.style.transform = previous;
    const bounds = stage.getBoundingClientRect();
    const origin = logic.zoomOriginX(rect.left, rect.width, bounds.left, bounds.right, zoomScale);
    song.style.setProperty("--zoom-origin", origin + "px");
  }

  grid.addEventListener("pointerover", function (event) {
    const song = event.target.closest(".song");
    if (song) placeZoom(song);
  });

  search.addEventListener("input", render);
  pause.addEventListener("click", function () {
    paused = !paused;
    syncPlayback();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", syncPlayback);

  function fetchSongList(url) {
    return fetch(url, { cache: "no-store" }).then(function (res) {
      var type = res.headers.get("content-type") || "";
      if (!res.ok || type.indexOf("json") === -1) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  fetchSongList("/api/songs")
    .then(function (data) {
      if (!Array.isArray(data) || data.length === 0) throw new Error("empty song list");
      return data;
    })
    .catch(function () {
      return fetchSongList("/songs/songs.json");
    })
    .then(function (data) {
      if (!Array.isArray(data)) throw new Error("bad payload");
      songs = logic.sortSongs(
        data
          .map(function (song) {
            return {
              id: String(song.id || ""),
              name: String(song.name || ""),
              singers: Array.isArray(song.singers) ? song.singers.map(String) : [],
            };
          })
          .filter(function (song) {
            return song.id && song.name;
          })
      );
      render();
    })
    .catch(function () {
      status.hidden = false;
      status.textContent = "歌单加载失败，请刷新页面重试";
    });
})();
