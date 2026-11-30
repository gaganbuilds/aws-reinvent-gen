(() => {
  "use strict";

  // Exact photo rectangle measured from template.png (1122 x 1402)
  const PHOTO_RECT = {
    x: 561,
    y: 623,
    width: 474,
    height: 621,
  };

  const heroPanel = document.getElementById("heroPanel");
  const creatorPanel = document.getElementById("creatorPanel");
  const startBadgeBtn = document.getElementById("startBadgeBtn");
  const backToHeroBtn = document.getElementById("backToHeroBtn");
  const brandHomeLink = document.getElementById("brandHomeLink");

  const photoInput = document.getElementById("photoInput");
  const uploadBtn = document.getElementById("uploadBtn");
  const changePhotoBtn = document.getElementById("changePhotoBtn");
  const adjustControls = document.getElementById("adjustControls");
  const generateBtn = document.getElementById("generateBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const canvas = document.getElementById("badgeCanvas");
  const ctx = canvas.getContext("2d");
  const zoomRange = document.getElementById("zoomRange");
  const zoomValue = document.getElementById("zoomValue");
  const errorMsg = document.getElementById("errorMsg");

  const templateImg = new Image();
  let templateLoaded = false;

  let userImg = null;
  let userObjectUrl = null;
  let generatedBlobUrl = null;

  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;

  let isDragging = false;
  let activePointerId = null;
  let lastPointerX = 0;
  let lastPointerY = 0;

  function showError(message) {
    errorMsg.textContent = message;
    errorMsg.hidden = false;
  }

  function clearError() {
    errorMsg.textContent = "";
    errorMsg.hidden = true;
  }

  function revokeGeneratedUrl() {
    if (generatedBlobUrl) {
      URL.revokeObjectURL(generatedBlobUrl);
      generatedBlobUrl = null;
    }
    downloadBtn.hidden = true;
    generateBtn.hidden = false;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function getPhotoDrawMetrics() {
    if (!userImg) return null;

    const imgW = userImg.naturalWidth;
    const imgH = userImg.naturalHeight;
    if (!imgW || !imgH) return null;

    // Cover-style scaling: preserves aspect ratio and fills PHOTO_RECT completely
    const baseScale = Math.max(
      PHOTO_RECT.width / imgW,
      PHOTO_RECT.height / imgH
    );
    const scale = baseScale * zoom;
    const drawW = imgW * scale;
    const drawH = imgH * scale;

    const maxOffsetX = Math.max(0, (drawW - PHOTO_RECT.width) / 2);
    const maxOffsetY = Math.max(0, (drawH - PHOTO_RECT.height) / 2);

    offsetX = clamp(offsetX, -maxOffsetX, maxOffsetX);
    offsetY = clamp(offsetY, -maxOffsetY, maxOffsetY);

    const drawX = PHOTO_RECT.x + (PHOTO_RECT.width - drawW) / 2 + offsetX;
    const drawY = PHOTO_RECT.y + (PHOTO_RECT.height - drawH) / 2 + offsetY;

    return { drawX, drawY, drawW, drawH };
  }

  function render() {
    if (!templateLoaded) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(templateImg, 0, 0, canvas.width, canvas.height);

    const metrics = getPhotoDrawMetrics();
    if (!metrics) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(PHOTO_RECT.x, PHOTO_RECT.y, PHOTO_RECT.width, PHOTO_RECT.height);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      userImg,
      metrics.drawX,
      metrics.drawY,
      metrics.drawW,
      metrics.drawH
    );
    ctx.restore();
  }

  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      scaleX,
      scaleY,
    };
  }

  function isInsidePhotoRect(canvasX, canvasY) {
    return (
      canvasX >= PHOTO_RECT.x &&
      canvasX <= PHOTO_RECT.x + PHOTO_RECT.width &&
      canvasY >= PHOTO_RECT.y &&
      canvasY <= PHOTO_RECT.y + PHOTO_RECT.height
    );
  }

  templateImg.addEventListener("load", () => {
    templateLoaded = true;
    canvas.width = templateImg.naturalWidth;
    canvas.height = templateImg.naturalHeight;
    render();
  });

  templateImg.addEventListener("error", () => {
    showError("Failed to load template.png. Make sure template.png is in the same folder.");
  });

  templateImg.src = "template.png";

  function showCreatorPanel() {
    heroPanel.hidden = true;
    creatorPanel.hidden = false;
  }

  function showHeroPanel(event) {
    if (event) event.preventDefault();
    creatorPanel.hidden = true;
    heroPanel.hidden = false;
  }

  startBadgeBtn.addEventListener("click", showCreatorPanel);
  backToHeroBtn.addEventListener("click", showHeroPanel);
  brandHomeLink.addEventListener("click", showHeroPanel);

  function openFilePicker() {
    clearError();
    photoInput.value = "";
    photoInput.click();
  }

  uploadBtn.addEventListener("click", openFilePicker);
  changePhotoBtn.addEventListener("click", openFilePicker);

  photoInput.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showError("Please select a valid image file.");
      return;
    }

    clearError();
    revokeGeneratedUrl();

    if (userObjectUrl) {
      URL.revokeObjectURL(userObjectUrl);
    }
    userObjectUrl = URL.createObjectURL(file);

    const img = new Image();
    img.onload = () => {
      userImg = img;
      zoom = 1;
      offsetX = 0;
      offsetY = 0;
      zoomRange.value = "1";
      zoomValue.textContent = "1.00x";

      uploadBtn.hidden = true;
      adjustControls.hidden = false;
      render();
    };
    img.onerror = () => {
      showError("Could not read the selected image. Please try another file.");
    };
    img.src = userObjectUrl;
  });

  zoomRange.addEventListener("input", () => {
    if (!userImg) return;
    zoom = parseFloat(zoomRange.value);
    zoomValue.textContent = `${zoom.toFixed(2)}x`;
    revokeGeneratedUrl();
    render();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (!userImg) return;
    const coords = getCanvasCoords(event.clientX, event.clientY);
    if (!isInsidePhotoRect(coords.x, coords.y)) return;

    isDragging = true;
    activePointerId = event.pointerId;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = "grabbing";
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!userImg) return;

    if (!isDragging) {
      const coords = getCanvasCoords(event.clientX, event.clientY);
      canvas.style.cursor = isInsidePhotoRect(coords.x, coords.y)
        ? "grab"
        : "default";
      return;
    }

    if (event.pointerId !== activePointerId) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const dx = (event.clientX - lastPointerX) * scaleX;
    const dy = (event.clientY - lastPointerY) * scaleY;

    lastPointerX = event.clientX;
    lastPointerY = event.clientY;

    offsetX += dx;
    offsetY += dy;

    revokeGeneratedUrl();
    render();
  });

  function stopDragging(event) {
    if (!isDragging || event.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    canvas.style.cursor = "grab";
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  canvas.addEventListener("pointerup", stopDragging);
  canvas.addEventListener("pointercancel", stopDragging);

  generateBtn.addEventListener("click", () => {
    if (!templateLoaded || !userImg) return;
    clearError();
    render();

    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            showError("Failed to generate PNG image.");
            return;
          }
          revokeGeneratedUrl();
          generatedBlobUrl = URL.createObjectURL(blob);
          generateBtn.hidden = true;
          downloadBtn.hidden = false;
        },
        "image/png",
        1.0
      );
    } catch (err) {
      showError(
        "Unable to export PNG. Please serve this folder over a local web server (e.g., python -m http.server)."
      );
    }
  });

  downloadBtn.addEventListener("click", () => {
    if (!generatedBlobUrl) return;
    const link = document.createElement("a");
    link.href = generatedBlobUrl;
    link.download = "aws-reinvent-badge.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });
})();
