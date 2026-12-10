const RAW_ROOT = 'assets/raw';
const RODA_DIR = `${RAW_ROOT}/S3resume5k-6000_envelope_t5_peak6`;

const comparisonCases = {
  '01': { number: '010', sample: 'wJVuQyGWyeOqeMFW' },
  '02': { number: '014', sample: 'wJXyPfTfwHKYRSiF' },
  '03': { number: '036', sample: 'wJmABKvxLNIkmKAZ' },
  '04': { number: '038', sample: 'wJmKdwubxyyvmauf' },
  '05': { number: '046', sample: 'wJreDjNDzQzgVXeG' },
};

const methodPath = {
  xdance: ({ sample }) => `${RAW_ROOT}/XD/${sample}.mp4`,
  musicinfuser: ({ sample }) => `${RAW_ROOT}/MF-5first-video/${sample}_generated.mp4`,
  omnidance: ({ sample }) => `${RAW_ROOT}/OmniDance/${sample}.mp4`,
  roda: ({ number, sample }) => `${RODA_DIR}/st5_sa6_${number}_${sample}_vl.mp4`,
};

function filename(src) {
  return decodeURIComponent(src.split('/').pop());
}

function updateProgress(video) {
  const progress = video.parentElement.querySelector('.video-progress');
  if (!progress || !video.duration) return;
  progress.value = String((video.currentTime / video.duration) * 1000);
}

function setPlayingState(video, playing) {
  const wrapper = video.parentElement;
  wrapper.classList.toggle('playing', playing);
  wrapper.classList.toggle('paused', !playing);
  const button = wrapper.querySelector('.video-toggle');
  if (button) button.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
}

function sourceFor(video) {
  return video.dataset.pendingSrc || video.dataset.src || '';
}

function toggleVideo(video) {
  if (video.paused) {
    const src = sourceFor(video);
    if (src && video.dataset.currentSrc !== src) {
      loadVideo(video, src);
    }
    video.play().catch(() => {});
  } else {
    video.pause();
  }
}

function setupVideoControls(video) {
  const wrapper = video.parentElement;
  video.preload = 'metadata';
  wrapper.classList.add('paused');

  if (!wrapper.querySelector('.video-toggle')) {
    const button = document.createElement('button');
    button.className = 'video-toggle';
    button.type = 'button';
    button.setAttribute('aria-label', 'Play video');
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleVideo(video);
    });
    wrapper.appendChild(button);
  }

  if (!wrapper.querySelector('.video-progress')) {
    const progress = document.createElement('input');
    progress.className = 'video-progress';
    progress.type = 'range';
    progress.min = '0';
    progress.max = '1000';
    progress.value = '0';
    progress.step = '1';
    progress.setAttribute('aria-label', 'Video progress');
    progress.addEventListener('input', () => {
      if (!video.duration) return;
      video.currentTime = (Number(progress.value) / 1000) * video.duration;
    });
    progress.addEventListener('click', (event) => event.stopPropagation());
    wrapper.appendChild(progress);
  }

  video.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleVideo(video);
  });
  wrapper.addEventListener('click', () => toggleVideo(video));
  video.addEventListener('play', () => setPlayingState(video, true));
  video.addEventListener('pause', () => setPlayingState(video, false));
  video.addEventListener('ended', () => setPlayingState(video, false));
  video.addEventListener('timeupdate', () => updateProgress(video));
  video.addEventListener('loadedmetadata', () => updateProgress(video));
}

function loadVideo(video, src) {
  const wrapper = video.parentElement;
  if (video.dataset.currentSrc === src) return;
  video.dataset.currentSrc = src;
  video.pause();
  video.removeAttribute('src');
  video.load();
  wrapper.classList.remove('loaded', 'errored', 'playing');
  wrapper.classList.add('loading');
  wrapper.classList.add('paused');
  const progress = wrapper.querySelector('.video-progress');
  if (progress) progress.value = '0';
  video.src = src;
  video.load();
  video.addEventListener('loadeddata', () => {
    wrapper.classList.remove('loading');
    wrapper.classList.add('loaded');
  }, { once: true });
  video.addEventListener('error', () => {
    wrapper.classList.remove('loading');
    wrapper.classList.add('errored');
  }, { once: true });
}

document.querySelectorAll('.video video').forEach(setupVideoControls);

const lazyVideoObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const video = entry.target.querySelector('video');
      const src = sourceFor(video);
      if (src) loadVideo(video, src);
    });
  }, { rootMargin: '600px 0px' })
  : null;

function scheduleVideo(video, src) {
  video.dataset.pendingSrc = src;
  if (video.dataset.currentSrc && video.dataset.currentSrc !== src) {
    video.pause();
    video.removeAttribute('src');
    video.load();
    delete video.dataset.currentSrc;
    video.parentElement.classList.remove('loaded', 'loading', 'errored', 'playing');
    video.parentElement.classList.add('paused');
  }
  if (lazyVideoObserver) {
    lazyVideoObserver.observe(video.parentElement);
  } else {
    loadVideo(video, src);
  }
}

document.querySelectorAll('video[data-src]').forEach((video) => {
  scheduleVideo(video, video.dataset.src);
});

function setCase(caseId) {
  const selected = comparisonCases[caseId];
  document.querySelectorAll('[data-method]').forEach((video) => {
    const src = methodPath[video.dataset.method](selected);
    video.nextElementSibling.textContent = filename(src);
    scheduleVideo(video, src);
  });
  document.querySelectorAll('[data-case]').forEach((button) => {
    button.classList.toggle('active', button.dataset.case === caseId);
  });
}

setCase('01');

document.querySelectorAll('[data-case]').forEach((button) => {
  button.onclick = () => setCase(button.dataset.case);
});

// Keep the text-edit example separate from the independent gallery players.
function setupTextComparison(group) {
  const videos = [...group.querySelectorAll('video[data-text-src]')];
  const playButton = group.querySelector('[data-text-play]');
  const restartButton = group.querySelector('[data-text-restart]');
  const progress = group.querySelector('[data-text-progress]');
  const time = group.querySelector('[data-text-time]');
  const status = group.querySelector('[data-text-status]');
  const audio = group.querySelector('[data-text-audio]');
  let requestedPlaying = false;
  let playRequest = 0;
  let loaded = false;
  let failed = false;

  function duration() {
    return videos.every((video) => Number.isFinite(video.duration) && video.duration > 0)
      ? Math.min(...videos.map((video) => video.duration)) : 0;
  }

  function clock(seconds) {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  }

  function updateTimeline() {
    const end = duration();
    const current = Math.min(videos[0].currentTime || 0, end);
    progress.disabled = !end || failed;
    progress.value = end ? String(current / end * 1000) : '0';
    progress.setAttribute('aria-valuetext', `${clock(current)} of ${clock(end)}`);
    time.textContent = `${clock(current)} / ${clock(end)}`;
  }

  function updateButton() {
    playButton.textContent = requestedPlaying ? 'Pause both' : 'Play both';
    playButton.setAttribute('aria-label', requestedPlaying ? 'Pause both videos' : 'Play both videos');
  }

  function load() {
    if (loaded) return;
    loaded = true;
    videos.forEach((video) => { video.src = video.dataset.textSrc; video.load(); });
  }

  function pause() {
    requestedPlaying = false;
    playRequest += 1;
    videos.forEach((video) => video.pause());
    updateButton();
  }

  function seek(seconds) {
    if (!duration()) return;
    videos.forEach((video) => { video.currentTime = seconds; });
    updateTimeline();
  }

  async function play() {
    load();
    if (failed) return;
    if (duration() && videos[0].currentTime >= duration() - 0.05) seek(0);
    requestedPlaying = true;
    const request = ++playRequest;
    updateButton();
    status.textContent = 'Loading both videos…';
    try {
      await Promise.all(videos.map((video) => video.play()));
      if (request !== playRequest) return;
      status.textContent = 'Playing together. Drag the timeline to seek both videos.';
    } catch (error) {
      if (request !== playRequest) return;
      pause();
      status.textContent = 'Playback could not start. Check the video files, then try Play both again.';
    }
  }

  playButton.addEventListener('click', () => {
    if (requestedPlaying) {
      pause();
      status.textContent = 'Paused. Both videos share the same timeline.';
    } else {
      play();
    }
  });
  restartButton.addEventListener('click', () => {
    pause();
    seek(0);
    play();
  });
  progress.addEventListener('input', () => seek(Number(progress.value) / 1000 * duration()));
  audio.addEventListener('change', () => {
    videos.forEach((video, index) => { video.muted = audio.value !== String(index); });
  });

  videos.forEach((video) => {
    video.addEventListener('loadedmetadata', updateTimeline);
    video.addEventListener('error', () => {
      failed = true;
      pause();
      updateTimeline();
      playButton.disabled = true;
      restartButton.disabled = true;
      status.textContent = 'A comparison video could not be loaded. Please reload the page to retry.';
    });
    video.addEventListener('ended', () => {
      pause();
      seek(duration());
      status.textContent = 'Comparison finished. Play both to watch again.';
    });
  });
  videos[0].addEventListener('timeupdate', () => {
    updateTimeline();
    if (!requestedPlaying || !duration()) return;
    if (videos[0].currentTime >= duration()) {
      pause();
      seek(duration());
      status.textContent = 'Comparison finished. Play both to watch again.';
    } else if (videos[1].readyState >= 2 && Math.abs(videos[1].currentTime - videos[0].currentTime) > 0.15) {
      videos[1].currentTime = videos[0].currentTime;
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && requestedPlaying) {
      pause();
      status.textContent = 'Paused while the page is in the background.';
    }
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        load();
        observer.disconnect();
      }
    }, { rootMargin: '400px 0px' });
    observer.observe(group);
  } else {
    load();
  }
}

document.querySelectorAll('[data-text-comparison]').forEach(setupTextComparison);
