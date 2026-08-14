(() => {
  "use strict";

  const EMOJI = {
    sadness: "😢",
    joy: "😊",
    love: "❤️",
    angry: "😠",
    happy: "😄",
  };

  const BAR_COLOR = {
    sadness: "#5b8def",
    joy: "#f2b84b",
    love: "#ea5d8f",
    angry: "#e5484d",
    happy: "#5fcf8f",
  };

  const body = document.body;
  const form = document.getElementById("analyzeForm");
  const textInput = document.getElementById("textInput");
  const charCount = document.getElementById("charCount");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const resultBlock = document.getElementById("resultBlock");
  const resultEmoji = document.getElementById("resultEmoji");
  const resultLabel = document.getElementById("resultLabel");
  const confidenceValue = document.getElementById("confidenceValue");
  const spectrumList = document.getElementById("spectrumList");
  const errorBlock = document.getElementById("errorBlock");
  const orb = document.getElementById("orb");
  const orbCaption = document.getElementById("orbCaption");
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");

  const setStatus = (state, label) => {
    statusDot.className = "status-dot " + state;
    statusText.textContent = label;
  };

  const checkHealth = async () => {
    try {
      const res = await fetch("/health");
      if (!res.ok) throw new Error("unhealthy");
      const data = await res.json();
      if (data.model_loaded) {
        setStatus("ready", "model ready");
      } else {
        setStatus("busy", "loading model");
        setTimeout(checkHealth, 2500);
      }
    } catch (err) {
      setStatus("down", "server unreachable");
    }
  };

  checkHealth();

  textInput.addEventListener("input", () => {
    charCount.textContent = textInput.value.length;
  });

  const setLoading = (isLoading) => {
    analyzeBtn.disabled = isLoading;
    analyzeBtn.classList.toggle("loading", isLoading);
    if (isLoading) {
      orbCaption.textContent = "reading…";
      body.setAttribute("data-emotion", "idle");
    }
  };

  const showError = (message) => {
    errorBlock.textContent = message;
    errorBlock.hidden = false;
    resultBlock.hidden = true;
    body.setAttribute("data-emotion", "error");
    orbCaption.textContent = "couldn't read that";
  };

  const renderResult = (data) => {
    errorBlock.hidden = true;
    resultBlock.hidden = false;

    const emotion = data.predicted_emotion;
    const confidencePct = Math.round(data.confidence * 100);

    body.setAttribute("data-emotion", emotion);
    orb.classList.toggle("confident", data.confidence >= 0.6);
    orb.classList.toggle("uncertain", data.confidence < 0.6);
    orbCaption.textContent = emotion;

    resultEmoji.textContent = EMOJI[emotion] || "🙂";
    resultLabel.textContent = emotion;
    confidenceValue.textContent = confidencePct;

    const entries = Object.entries(data.all_prediction).sort((a, b) => b[1] - a[1]);

    spectrumList.innerHTML = "";
    entries.forEach(([label, value]) => {
      const pct = Math.round(value * 100);
      const li = document.createElement("li");
      li.className = "spectrum-row" + (label === emotion ? " top" : "");

      const name = document.createElement("span");
      name.className = "spectrum-name";
      name.textContent = label;

      const track = document.createElement("span");
      track.className = "spectrum-track";
      const fill = document.createElement("span");
      fill.className = "spectrum-fill";
      fill.style.setProperty("--bar-color", BAR_COLOR[label] || "var(--accent)");
      track.appendChild(fill);

      const pctEl = document.createElement("span");
      pctEl.className = "spectrum-pct";
      pctEl.textContent = pct + "%";

      li.append(name, track, pctEl);
      spectrumList.appendChild(li);

      // animate after layout so the transition actually plays
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fill.style.width = pct + "%";
        });
      });
    });
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = textInput.value.trim();
    if (!text) return;

    setLoading(true);

    try {
      const res = await fetch("/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (res.status === 503) {
        showError("The model is still warming up — try again in a moment.");
        return;
      }
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        showError((detail && detail.detail) || "Something went wrong reading that sentence.");
        return;
      }

      const data = await res.json();
      renderResult(data);
    } catch (err) {
      showError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  });
})();