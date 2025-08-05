const audio = document.getElementById('kirtan');
const lyricsBox = document.getElementById('lyrics-box');
const songSelector = document.getElementById('song-selector');
const recordingsList = document.getElementById('recordings-list');
const recordBtn = document.getElementById('record-btn');
const stopBtn = document.getElementById('stop-btn');
const recordingIndicator = document.getElementById('recording-indicator');

let lyrics = [];
let currentIndex = -1;
let mediaRecorder;
let recordedChunks = [];
let micStream;
let mixedStream;
let audioCtx;
let destination;
let micSource, audioSource, gainNode;

// Track recording counts per song
const recordingCounts = {};
let currentSongFile = 'Aawya_Swami_Aawya_re_Aawya.mp3';

function loadSong(songFile, lyricsFile) {
  audio.src = `kirtans/${songFile}`;
  currentSongFile = songFile;
  if (!recordingCounts[songFile]) recordingCounts[songFile] = 0;
  fetch(`lyrics/${lyricsFile}`)
    .then(res => res.json())
    .then(data => {
      lyrics = data;
      renderLyrics();
    });
}

function renderLyrics() {
  lyricsBox.innerHTML = '';
  lyrics.forEach((line, index) => {
    const p = document.createElement('p');
    p.classList.add('lyric-line');
    p.setAttribute('data-index', index);
    p.textContent = line.line;
    lyricsBox.appendChild(p);
  });
  currentIndex = -1;
}

audio.addEventListener('timeupdate', () => {
  if (!lyrics.length) return;

  const currentTime = audio.currentTime;
  for (let i = lyrics.length - 1; i >= 0; i--) {
    if (currentTime >= lyrics[i].time) {
      if (currentIndex !== i) {
        document.querySelectorAll('.lyric-line').forEach(el => el.classList.remove('active'));
        const line = document.querySelector(`.lyric-line[data-index="${i}"]`);
        if (line) line.classList.add('active');
        currentIndex = i;
      }
      break;
    }
  }
});

songSelector.addEventListener('change', () => {
  const val = songSelector.value;
  if (val === 'Aawya') loadSong('Aawya_Swami_Aawya_re_Aawya.mp3', 'lyrics1.json');
  if (val === 'Yogi') loadSong('Yogi Avo Te Rang.mp3', 'lyrics2.json');
});

// Helper: get supported mime type for MediaRecorder
function getSupportedMimeType() {
  const types = [
    'audio/mp4', // Safari 17+
    'audio/mpeg', // mp3
    'audio/webm',
    'audio/ogg'
  ];
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

recordBtn.addEventListener('click', async () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') return; // Prevent double start

  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Safari: must create new AudioContext for each session
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    destination = audioCtx.createMediaStreamDestination();

    micSource = audioCtx.createMediaStreamSource(micStream);
    micSource.connect(destination);

    audioSource = audioCtx.createMediaElementSource(audio);

    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0.4;

    audioSource.connect(gainNode).connect(destination);
    audioSource.connect(audioCtx.destination);

    mixedStream = destination.stream;

    // Use a supported mime type
    const mimeType = getSupportedMimeType();
    if (!mimeType) {
      alert('No supported audio recording format found in this browser.');
      cleanupAudio();
      return;
    }

    mediaRecorder = new MediaRecorder(mixedStream, { mimeType });
    recordedChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      // Increment recording count for this song
      const baseName = currentSongFile.replace(/\.[^/.]+$/, '');
      recordingCounts[currentSongFile] = (recordingCounts[currentSongFile] || 0) + 1;
      const recNum = recordingCounts[currentSongFile];

      const ext = mimeType.split('/')[1];
      const blob = new Blob(recordedChunks, { type: mimeType });
      const url = URL.createObjectURL(blob);

      const div = document.createElement('div');
      div.className = 'recording-item';

      const player = document.createElement('audio');
      player.controls = true;
      player.src = url;
      player.setAttribute('type', mimeType);

      const downloadBtn = document.createElement('a');
      downloadBtn.href = url;
      downloadBtn.download = `${baseName}-${recNum}.${ext}`;
      downloadBtn.textContent = '⬇️';
      downloadBtn.className = 'download-btn';
      downloadBtn.title = 'Download';

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = '🗑️';
      deleteBtn.className = 'delete-btn';
      deleteBtn.title = 'Delete';
      deleteBtn.onclick = () => div.remove();

      div.append(player, downloadBtn, deleteBtn);
      recordingsList.appendChild(div);

      cleanupAudio();
      recordingIndicator.style.display = 'none';
    };

    // Show indicator, reset audio, start recording
    recordingIndicator.style.display = '';
    audio.currentTime = 0;
    audio.play();
    mediaRecorder.start();

  } catch (err) {
    alert('Microphone access required.');
    console.error(err);
    cleanupAudio();
    recordingIndicator.style.display = 'none';
  }
});

stopBtn.addEventListener('click', () => {
  // Only stop if recording is active
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    // Pause audio first to avoid Safari bug
    audio.pause();
    // Stop the recorder (triggers onstop)
    mediaRecorder.stop();
    // Hide indicator immediately
    recordingIndicator.style.display = 'none';
  } else {
    // If not recording, ensure everything is cleaned up for next try
    cleanupAudio();
    recordingIndicator.style.display = 'none';
  }
});

function cleanupAudio() {
  try {
    micStream?.getTracks().forEach(track => track.stop());
    mixedStream?.getTracks().forEach(track => track.stop());
    audioSource?.disconnect();
    micSource?.disconnect();
    gainNode?.disconnect();
    destination?.disconnect();
    if (audioCtx && audioCtx.state !== 'closed') audioCtx.close();
  } catch (e) {
    // ignore
  }
  audioCtx = null;
  micStream = null;
  mixedStream = null;
  micSource = null;
  audioSource = null;
  gainNode = null;
  destination = null;
  mediaRecorder = null;
}

// Initial load
loadSong('Aawya_Swami_Aawya_re_Aawya.mp3', 'lyrics1.json');

// About modal logic
const aboutBtn = document.querySelector('.nav-btn[title="About"]');
const aboutModal = document.getElementById('about-modal');
const closeAbout = document.getElementById('close-about');

aboutBtn.addEventListener('click', () => {
  aboutModal.style.display = 'block';
});

closeAbout.addEventListener('click', () => {
  aboutModal.style.display = 'none';
});

// Optional: Close modal when clicking outside the modal content
window.addEventListener('click', (event) => {
  if (event.target === aboutModal) {
    aboutModal.style.display = 'none';
  }
});
