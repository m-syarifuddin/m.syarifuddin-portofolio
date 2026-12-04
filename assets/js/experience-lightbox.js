const experienceLightbox = document.createElement("dialog");
experienceLightbox.className = "experience-lightbox";
experienceLightbox.setAttribute("aria-labelledby", "experience-lightbox-title");
experienceLightbox.innerHTML = `
  <button type="button" class="experience-lightbox-close" aria-label="Tutup">&times;</button>
  <div class="experience-lightbox-layout">
    <div class="experience-lightbox-image-wrap"><img class="experience-lightbox-image" alt=""></div>
    <div class="experience-lightbox-details">
      <h2 id="experience-lightbox-title"></h2>
      <p class="experience-lightbox-description"></p>
    </div>
  </div>`;
document.body.appendChild(experienceLightbox);

const lightboxImage = experienceLightbox.querySelector(".experience-lightbox-image");
const lightboxTitle = experienceLightbox.querySelector("#experience-lightbox-title");
const lightboxDescription = experienceLightbox.querySelector(".experience-lightbox-description");

document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-experience-lightbox]");
  if (trigger) {
    lightboxImage.src = trigger.dataset.image;
    lightboxImage.alt = trigger.dataset.title || "Foto pengalaman";
    lightboxTitle.textContent = trigger.dataset.title || "Pengalaman";
    lightboxDescription.textContent = trigger.dataset.description || "Deskripsi belum tersedia.";
    experienceLightbox.showModal();
  }
});

experienceLightbox.querySelector(".experience-lightbox-close").addEventListener("click", () => {
  experienceLightbox.close();
});

experienceLightbox.addEventListener("click", event => {
  if (event.target === experienceLightbox) experienceLightbox.close();
});
