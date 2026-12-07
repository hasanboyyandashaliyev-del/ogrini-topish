import "./style.css";

const MODEL_URL =
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
const STORAGE_KEY = "consent-face-profiles";
const SCAN_INTERVAL_MS = 180;

const state = {
  stream: null,
  profiles: [],
  scanning: false,
  location: null,
  modelsReady: false,
  cameraDevices: [],
};

function loadProfiles() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]").map((profile) => ({
      ...profile,
      descriptor: profile.descriptor ? new Float32Array(profile.descriptor) : null,
    }));
  } catch {
    return [];
  }
}

function saveProfiles() {
  const serializable = state.profiles.map((profile) => ({
    name: profile.name,
    descriptor: profile.descriptor ? Array.from(profile.descriptor) : null,
  }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
}

document.querySelector("#app").innerHTML = `
  <div class="app-shell" id="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 10c0-2 1.8-3 4-3s4 1 4 3v4c0 2-1.8 3.5-4 3.5S8 16 8 14v-4Z"/><circle cx="10" cy="11" r=".7"/><circle cx="14" cy="11" r=".7"/><path d="M10 14c1.3 1 2.7 1 4 0"/></svg>
        </div>
        <div><strong>FACE CHECK</strong><span>ROZILIK ASOSIDA</span></div>
      </div>
      <nav aria-label="Asosiy menyu">
        <button class="active" type="button" id="nav-home"><span class="nav-icon">⌂</span><span>Boshqaruv</span></button>
        <button type="button" id="nav-register"><span class="nav-icon">＋</span><span>Ma'lumot kiritish</span></button>
        <button type="button" id="nav-scan"><span class="nav-icon">◎</span><span>Tekshirish</span></button>
      </nav>
      <div class="privacy-note">
        <strong>Maxfiylik</strong>
        <p>Yuz ma'lumotlari faqat ushbu brauzerda saqlanadi.</p>
      </div>
    </aside>

    <main>
      <header class="topbar">
        <div>
          <p class="eyebrow">SHAXSNI ANIQLASH PANELI</p>
          <h1>Boshqaruv markazi</h1>
        </div>
        <div class="topbar-actions">
          <span class="status-pill"><i></i><span id="model-status">Modellar yuklanmoqda</span></span>
          <button class="secondary-button" id="logout-button" type="button">Chiqish</button>
        </div>
      </header>

      <section class="content-grid" id="dashboard-view">
        <div class="left-column">
          <div id="camera-home-anchor" hidden></div>
          <section class="camera-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">KAMERA</p>
                <h2>Jonli ko'rinish</h2>
              </div>
              <div class="camera-controls">
                <input id="camera-search" type="search" placeholder="Kamera qidirish..." aria-label="Kameralarni qidirish" hidden />
                <select id="camera-select" aria-label="Kamera tanlash" disabled>
                  <option value="">Kamera topilmagan</option>
                </select>
                <button class="secondary-button" id="camera-button" type="button">Kamerani yoqish</button>
              </div>
            </div>
            <div class="video-wrap">
              <video id="video" autoplay muted playsinline></video>
              <canvas id="overlay"></canvas>
              <div class="camera-placeholder" id="camera-placeholder">
                <div class="face-icon" aria-hidden="true">◎</div>
                <strong>Kamera faol emas</strong>
                <span>Davom etish uchun kamera ruxsatini bering</span>
              </div>
            </div>
            <div class="camera-actions">
              <button class="primary-button" id="register-button" type="button">Ma'lumot kiritish</button>
              <button class="scan-button" id="scan-button" type="button"><span>◎</span> Tanishni boshlash</button>
            </div>
          </section>

          <div id="profiles-home-anchor" hidden></div>
          <section class="profiles-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Lokal bazada</p>
                <h2>Ro'yxatdan o'tganlar</h2>
              </div>
              <span class="count-badge" id="profile-count">${state.profiles.length}</span>
            </div>
            <div class="profile-list" id="profile-list"></div>
          </section>
        </div>

        <aside class="right-column">
          <section class="location-card">
            <div class="section-heading compact">
              <div>
                <p class="eyebrow">JOYLASHUV</p>
                <h2>Joriy manzil</h2>
              </div>
              <button class="icon-button" id="location-button" type="button" title="Joylashuvni olish" aria-label="Joylashuvni olish">⌖</button>
            </div>
            <iframe id="map" title="Google Xarita" loading="lazy" src="https://maps.google.com/maps?q=Namangan%20Uzbekistan&z=12&output=embed"></iframe>
            <div class="location-info" id="location-info">
              <span>Joylashuv olinmagan</span>
              <small>Qurilma GPS ruxsatini bering</small>
            </div>
          </section>

          <div id="result-home-anchor" hidden></div>
          <section class="result-card">
            <p class="eyebrow">OXIRGI NATIJA</p>
            <div class="result-empty" id="result">
              <div class="result-icon">◎</div>
              <strong>Natija kutilmoqda</strong>
              <span>Yuzni tanish uchun tekshirishni boshlang</span>
            </div>
          </section>
        </aside>
      </section>
      <section id="verification-panel" class="verification-panel" hidden>
        <div class="verification-heading">
          <div>
            <p class="eyebrow">RO'YXATDAGI PROFILLAR BILAN</p>
            <h2>Shaxsni tekshirish</h2>
          </div>
          <span class="verification-hint">Kamerani yoqing va “Tanishni boshlash” tugmasini bosing.</span>
        </div>
        <div class="verification-grid">
          <div id="verification-camera-slot"></div>
          <div class="verification-side">
            <div id="verification-profiles-slot"></div>
            <div id="verification-result-slot"></div>
          </div>
        </div>
      </section>
      <section id="data-entry-panel" class="data-entry-panel" hidden>
        <div class="data-entry-card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">YANGI PROFIL</p>
              <h2>Shaxs ma'lumotlarini kiriting</h2>
            </div>
            <span class="count-badge">01</span>
          </div>
          <p class="data-entry-description">Avval ismni saqlang. Keyin ro'yxatdagi profilga kameradan yuzni ulashing.</p>
          <form id="data-entry-form">
            <label for="profile-name">To'liq ism</label>
            <input id="profile-name" name="name" autocomplete="name" required maxlength="60" placeholder="Masalan: Alisher Karimov" />
            <label class="consent-check">
              <input id="profile-consent" type="checkbox" required />
              <span>Ushbu ma'lumotni kiritish uchun tegishli shaxsning roziligi bor.</span>
            </label>
            <p class="form-message" id="form-message" role="status"></p>
            <div class="dialog-actions">
              <button class="secondary-button" id="cancel-entry" type="button">Bekor qilish</button>
              <button class="primary-button" type="submit">Ma'lumotni saqlash</button>
            </div>
          </form>
        </div>
      </section>
    </main>
  </div>
`;

const video = document.querySelector("#video");
const canvas = document.querySelector("#overlay");
const cameraButton = document.querySelector("#camera-button");
const cameraSearch = document.querySelector("#camera-search");
const cameraSelect = document.querySelector("#camera-select");
const registerButton = document.querySelector("#register-button");
const scanButton = document.querySelector("#scan-button");
const profileList = document.querySelector("#profile-list");
const cameraCard = document.querySelector(".camera-card");
const profilesCard = document.querySelector(".profiles-card");
const resultCard = document.querySelector(".result-card");

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/logout", { method: "POST" });
    if (!response.ok) throw new Error(`Chiqish so'rovi xatosi: ${response.status}`);
    if (state.stream) stopCamera();
    window.location.replace("/");
  } catch (error) {
    console.error("Tizimdan chiqib bo'lmadi:", error);
    showResult("Chiqish bajarilmadi", "Server bilan qayta urinib ko'ring.", "error");
  }
});

function renderProfiles() {
  document.querySelector("#profile-count").textContent = state.profiles.length;
  if (!state.profiles.length) {
    profileList.innerHTML = `
      <div class="profiles-empty">
        <span>＋</span>
        <p>Hali ro'yxatga olingan shaxs yo'q</p>
      </div>`;
    return;
  }
  profileList.innerHTML = state.profiles.map((profile, index) => `
    <article class="profile-row">
      <div class="profile-avatar">${escapeHtml(profile.name).charAt(0).toUpperCase()}</div>
      <div><strong>${escapeHtml(profile.name)}</strong><small>${profile.descriptor ? "Yuz profili tayyor" : "Yuz hali ulanmagan"}</small></div>
      <button class="attach-face" type="button" data-attach="${index}">${profile.descriptor ? "Yuzni yangilash" : "Yuzni ulash"}</button>
      <button type="button" data-delete="${index}" aria-label="${escapeHtml(profile.name)} profilini o'chirish">×</button>
    </article>
  `).join("");
  profileList.querySelectorAll("[data-attach]").forEach((button) => {
    button.addEventListener("click", async () => {
      const index = Number(button.dataset.attach);
      if (!state.stream) {
        const started = await startCamera();
        if (!started) return;
      }
      const detection = await detectFace();
      if (!detection) {
        showResult("Yuz topilmadi", "Yuzni kameraga aniq qarating.", "error");
        return;
      }
      state.profiles[index].descriptor = detection.descriptor;
      try {
        saveProfiles();
      } catch (error) {
        state.profiles[index].descriptor = null;
        console.error("Yuz profilini saqlab bo'lmadi:", error);
        showResult("Saqlash muvaffaqiyatsiz", "Brauzer xotirasini tekshiring.", "error");
        return;
      }
      renderProfiles();
      showResult("Yuz ulandi", `${state.profiles[index].name} profili saqlandi.`, "success");
    });
  });
  profileList.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.delete);
      state.profiles.splice(index, 1);
      saveProfiles();
      renderProfiles();
    });
  });
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

async function loadModels() {
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    state.modelsReady = true;
    document.querySelector("#model-status").textContent = "Tizim tayyor";
  } catch (error) {
    console.error(error);
    document.querySelector("#model-status").textContent = "Modellar yuklanmadi";
  }
}

async function startCamera() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      showResult("Kamera qo'llab-quvvatlanmaydi", "HTTPS yoki localhost orqali saytni oching.", "error");
      return;
    }
    const selectedDeviceId = cameraSelect.value;
    const videoConstraints = selectedDeviceId
      ? { deviceId: { exact: selectedDeviceId } }
      : { facingMode: "user" };
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { ...videoConstraints, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    video.srcObject = state.stream;
    await video.play();
    document.querySelector("#camera-placeholder").classList.add("hidden");
    cameraButton.textContent = "Kamerani o'chirish";
    await refreshCameraDevices();
    return true;
  } catch (error) {
    const messages = {
      NotAllowedError: "Brauzer sozlamalaridan kameraga ruxsat bering.",
      NotFoundError: "Qurilmada kamera topilmadi. Kamera ulanganini tekshiring.",
      NotReadableError: "Kamera band yoki boshqa dastur ishlatyapti.",
      OverconstrainedError: "Tanlangan kamera ushbu sozlamalarda ishlamaydi.",
      SecurityError: "Kameraga kirish uchun HTTPS yoki localhost kerak.",
    };
    const detail = messages[error.name] || `Kamera xatosi: ${error.message || error.name}`;
    showResult("Kamera ochilmadi", detail, "error");
    console.error("Kamera ishga tushmadi:", error);
    return false;
  }
}

function stopCamera() {
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
  video.srcObject = null;
  document.querySelector("#camera-placeholder").classList.remove("hidden");
  cameraButton.textContent = "Kamerani yoqish";
  state.scanning = false;
  scanButton.innerHTML = "<span>◎</span> Tanishni boshlash";
  const context = canvas.getContext("2d");
  context?.clearRect(0, 0, canvas.width, canvas.height);
}

cameraButton.addEventListener("click", () => {
  if (state.stream) stopCamera();
  else startCamera();
});

async function refreshCameraDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const devices = await navigator.mediaDevices.enumerateDevices();
  state.cameraDevices = devices
    .filter((device) => device.kind === "videoinput")
    .map((device, index) => ({
      deviceId: device.deviceId,
      displayName: device.label || `Kamera ${index + 1}`,
    }));
  cameraSearch.hidden = state.cameraDevices.length < 2;
  renderCameraOptions();
}

function renderCameraOptions() {
  const query = cameraSearch.value.trim().toLocaleLowerCase();
  const selectedDeviceId = cameraSelect.value;
  const matchingCameras = state.cameraDevices.filter((device) =>
    device.displayName.toLocaleLowerCase().includes(query),
  );
  cameraSelect.innerHTML = matchingCameras.length
    ? matchingCameras.map((camera) =>
        `<option value="${escapeHtml(camera.deviceId)}">${escapeHtml(camera.displayName)}</option>`,
      ).join("")
    : `<option value="">${state.cameraDevices.length ? "Mos kamera topilmadi" : "Kamera topilmadi"}</option>`;
  cameraSelect.value = matchingCameras.some((camera) => camera.deviceId === selectedDeviceId)
    ? selectedDeviceId
    : matchingCameras[0]?.deviceId || "";
  cameraSelect.disabled = matchingCameras.length === 0;
}

cameraSearch.addEventListener("input", renderCameraOptions);

cameraSelect.addEventListener("change", () => {
  if (!state.stream) return;
  stopCamera();
  startCamera();
});

navigator.mediaDevices?.addEventListener("devicechange", refreshCameraDevices);

function getDetectionOptions() {
  return new faceapi.TinyFaceDetectorOptions({
    inputSize: 320,
    scoreThreshold: 0.55,
  });
}

async function detectFace() {
  if (!state.modelsReady) {
    showResult("Yuklanmoqda", "Yuz modellarini kuting.", "error");
    return null;
  }
  const detection = await faceapi
    .detectSingleFace(video, getDetectionOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (!detection) return null;
  return detection;
}

const dashboardView = document.querySelector("#dashboard-view");
const dataEntryPanel = document.querySelector("#data-entry-panel");
const verificationPanel = document.querySelector("#verification-panel");
const dataEntryForm = document.querySelector("#data-entry-form");
const formMessage = document.querySelector("#form-message");

function showView(view) {
  const isEntryView = view === "entry";
  const isVerificationView = view === "verification";
  dashboardView.hidden = isEntryView || isVerificationView;
  dataEntryPanel.hidden = !isEntryView;
  verificationPanel.hidden = !isVerificationView;
  document.querySelector("#nav-home").classList.toggle("active", !isEntryView && !isVerificationView);
  document.querySelector("#nav-register").classList.toggle("active", isEntryView);
  document.querySelector("#nav-scan").classList.toggle("active", isVerificationView);
  if (isVerificationView) {
    document.querySelector("#verification-camera-slot").append(cameraCard);
    document.querySelector("#verification-profiles-slot").append(profilesCard);
    document.querySelector("#verification-result-slot").append(resultCard);
  } else {
    document.querySelector("#camera-home-anchor").after(cameraCard);
    document.querySelector("#profiles-home-anchor").after(profilesCard);
    document.querySelector("#result-home-anchor").after(resultCard);
  }
  if (isEntryView) document.querySelector("#profile-name").focus();
}

document.querySelector("#nav-home").addEventListener("click", () => showView("dashboard"));
document.querySelector("#nav-register").addEventListener("click", () => {
  formMessage.textContent = "";
  showView("entry");
});
document.querySelector("#nav-scan").addEventListener("click", () => {
  showView("verification");
});
registerButton.addEventListener("click", () => {
  formMessage.textContent = "";
  showView("entry");
});
document.querySelector("#cancel-entry").addEventListener("click", () => showView("dashboard"));

dataEntryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#profile-name").value.trim();
  if (!name) return;
  state.profiles.push({ name, descriptor: null });
  try {
    saveProfiles();
  } catch (error) {
    state.profiles.pop();
    console.error("Profilni saqlab bo'lmadi:", error);
    formMessage.textContent = "Ma'lumotni saqlab bo'lmadi. Brauzer xotirasini tekshiring.";
    return;
  }
  renderProfiles();
  dataEntryForm.reset();
  showView("dashboard");
  showResult("Ma'lumot saqlandi", `${name} profili yaratildi. Yuzni ulash uchun kameradan foydalaning.`, "success");
});

function euclideanDistance(first, second) {
  let sum = 0;
  for (let i = 0; i < first.length; i += 1) {
    sum += (first[i] - second[i]) ** 2;
  }
  return Math.sqrt(sum);
}

async function runScan() {
  if (!state.scanning || !state.stream) return;
  try {
    const detection = await detectFace();
    if (!state.scanning || !state.stream) return;
    const displaySize = { width: video.videoWidth, height: video.videoHeight };
    faceapi.matchDimensions(canvas, displaySize);
    const context = canvas.getContext("2d");
    context?.clearRect(0, 0, canvas.width, canvas.height);

    if (detection) {
      const resized = faceapi.resizeResults(detection, displaySize);
      faceapi.draw.drawDetections(canvas, [resized]);

      let best = null;
      let bestDistance = Infinity;
      state.profiles.forEach((profile) => {
        if (!profile.descriptor) return;
        const distance = euclideanDistance(detection.descriptor, profile.descriptor);
        if (distance < bestDistance) {
          best = profile;
          bestDistance = distance;
        }
      });

      if (best && bestDistance < 0.45) {
        showResult("Rozilik berilgan shaxs", `${best.name} (${Math.round((1 - bestDistance) * 100)}% moslik)`, "success");
      } else {
        showResult("Noma'lum yuz", "Bu yuz lokal ro'yxatda topilmadi.", "error");
      }
    } else {
      showResult("Yuz topilmadi", "Kadrga yaqinroq turing.", "neutral");
    }
    window.setTimeout(runScan, SCAN_INTERVAL_MS);
  } catch (error) {
    if (!state.scanning || !state.stream) return;
    console.error("Yuzni tekshirishda xatolik:", error);
    state.scanning = false;
    scanButton.innerHTML = "<span>◎</span> Tanishni boshlash";
    showResult("Skanerda xatolik", "Kamerani va Face AI modellarini tekshirib, qayta urinib ko'ring.", "error");
  }
}

scanButton.addEventListener("click", async () => {
  if (!state.modelsReady) {
    showResult("Yuklanmoqda", "Yuz modellarini kuting.", "neutral");
    return;
  }
  if (!state.stream) {
    const started = await startCamera();
    if (!started) return;
  }
  state.scanning = !state.scanning;
  scanButton.innerHTML = state.scanning
    ? "<span>■</span> Tanishni to'xtatish"
    : "<span>◎</span> Tanishni boshlash";
  if (state.scanning) runScan();
});

function showResult(title, detail, type) {
  const result = document.querySelector("#result");
  result.className = `result-${type}`;
  result.innerHTML = `
    <div class="result-icon">${type === "success" ? "✓" : type === "error" ? "!" : "◎"}</div>
    <strong>${escapeHtml(title)}</strong>
    <span>${escapeHtml(detail)}</span>`;
}

document.querySelector("#location-button").addEventListener("click", () => {
  requestLocation();
});

function requestLocation() {
  if (!navigator.geolocation) {
    showLocationError("Geolokatsiya qo'llab-quvvatlanmaydi");
    return;
  }
  document.querySelector("#location-info").innerHTML =
    "<span>Joylashuv so'ralmoqda...</span><small>GPS ruxsatini tasdiqlang</small>";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      state.location = { latitude, longitude, accuracy };
      document.querySelector("#map").src =
        `https://maps.google.com/maps?q=${latitude},${longitude}&z=16&output=embed`;
      document.querySelector("#location-info").innerHTML =
        `<span>${latitude.toFixed(5)}, ${longitude.toFixed(5)}</span>` +
        `<small>Taxminiy aniqlik: ${Math.round(accuracy)} metr</small>`;
    },
    () => showLocationError("Joylashuv ruxsati berilmadi"),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
  );
}

function showLocationError(message) {
  document.querySelector("#location-info").innerHTML =
    `<span>${escapeHtml(message)}</span><small>Brauzer sozlamalarini tekshiring</small>`;
}

state.profiles = loadProfiles();
renderProfiles();
loadModels();
refreshCameraDevices();
requestLocation();
