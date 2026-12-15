import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  query,
  orderBy,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAR_sTBGoSCfJd3DfLSMv-Pqbn0Trk7u9I",
  authDomain: "gramclone-c9f46.firebaseapp.com",
  projectId: "gramclone-c9f46",
  storageBucket: "gramclone-c9f46.firebasestorage.app",
  messagingSenderId: "124802832616",
  appId: "1:124802832616:web:74e202bb54dc4eeb21515d"
};

const CLOUDINARY_CLOUD_NAME = "wzv7crt0";
const CLOUDINARY_UPLOAD_PRESET = "wzv7crt0";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let authMode = "login";
let uploadType = "post";
let selectedFile = null;
let selectedMediaType = "image";
let posts = [];
let stories = [];
let storyTimer = null;

// AUTH STATE LISTENER
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  const authBtn = document.getElementById("authBtn");
  const banner = document.getElementById("userBanner");

  if (user) {
    const name = user.displayName || user.email.split("@")[0];
    authBtn.textContent = "Log Out";
    banner.textContent = `Signed in as @${name}`;
  } else {
    authBtn.textContent = "Log In";
    banner.textContent = "Viewing as guest — Log In or Sign Up to post, like & comment";
  }
  renderFeed();
});

// LIVE FIRESTORE FEED LISTENER
const postsQuery = query(collection(db, "posts"), orderBy("createdAt", "desc"));
onSnapshot(postsQuery, (snapshot) => {
  posts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderFeed();
});

// LIVE FIRESTORE STORIES LISTENER (24-HOUR FILTER)
const storiesQuery = query(collection(db, "stories"), orderBy("createdAt", "desc"));
onSnapshot(storiesQuery, (snapshot) => {
  const dayMs = 24 * 60 * 60 * 1000;
  stories = snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((s) => Date.now() - s.createdAt < dayMs);
  renderStories();
});

function formatTimeAgo(ts) {
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function renderStories() {
  const bar = document.getElementById("storiesBar");
  let html = `
    <div class="story-item" onclick="handleCreateClick('story')">
      <div class="story-ring add-ring"><div class="story-avatar">+</div></div>
      <span class="story-name">Your Story</span>
    </div>
  `;

  stories.forEach((story, idx) => {
    const thumb = story.mediaType === "video"
      ? `<div class="story-avatar">▶</div>`
      : `<img class="story-avatar" src="${story.mediaUrl}" alt="${story.username}" />`;

    html += `
      <div class="story-item" onclick="viewStory(${idx})">
        <div class="story-ring">${thumb}</div>
        <span class="story-name">${story.username}</span>
      </div>
    `;
  });

  bar.innerHTML = html;
}

window.renderFeed = function () {
  const feed = document.getElementById("feed");
  const queryText = document.getElementById("searchInput").value.trim().toLowerCase();

  const filtered = posts.filter(
    (p) =>
      p.username.toLowerCase().includes(queryText) ||
      (p.caption || "").toLowerCase().includes(queryText)
  );

  if (!filtered.length) {
    feed.innerHTML = `<p style="text-align:center;color:var(--muted);">No posts yet. Click <strong>+ Create</strong> to share the first photo or video!</p>`;
    return;
  }

  feed.innerHTML = filtered
    .map((post) => {
      const likedBy = post.likedBy || [];
      const isLiked = currentUser ? likedBy.includes(currentUser.uid) : false;
      const isOwner = currentUser && post.uid === currentUser.uid;

      const mediaTag =
        post.mediaType === "video"
          ? `<video src="${post.mediaUrl}" controls playsinline></video>`
          : `<img src="${post.mediaUrl}" alt="Post by ${post.username}" />`;

      const commentsHtml = (post.comments || [])
        .map((c) => `<div class="comment-item"><strong>${c.user}</strong> ${c.text}</div>`)
        .join("");

      return `
      <article class="post-card">
        <div class="post-header">
          <div class="post-user">
            <div class="mini-avatar">${post.username[0].toUpperCase()}</div>
            <span>${post.username}</span>
          </div>
          <span class="post-time">${formatTimeAgo(post.createdAt)}</span>
        </div>

        <div class="post-media-wrap" ondblclick="doubleClickLike('${post.id}', this)">
          ${mediaTag}
          <div class="heart-burst">❤️</div>
        </div>

        <div class="post-body">
          <div class="post-actions">
            <button class="action-btn" onclick="toggleLike('${post.id}')">${isLiked ? "❤️" : "🤍"}</button>
            <button class="action-btn" onclick="focusComment('${post.id}')">💬</button>
            ${isOwner ? `<button class="action-btn delete-btn" onclick="deletePost('${post.id}')">Delete</button>` : ""}
          </div>

          <div class="likes-count">${likedBy.length} ${likedBy.length === 1 ? "like" : "likes"}</div>
          <div class="caption"><strong>${post.username}</strong> ${post.caption || ""}</div>

          <div class="comments-list">${commentsHtml}</div>

          <form class="comment-form" onsubmit="addComment(event, '${post.id}')">
            <input type="text" id="comment-${post.id}" placeholder="Add a comment..." required />
            <button type="submit">Post</button>
          </form>
        </div>
      </article>
    `;
    })
    .join("");
};

// AUTH MODAL & HANDLERS
window.handleAuthClick = function () {
  if (currentUser) {
    signOut(auth);
  } else {
    openAuthModal("login");
  }
};

window.openAuthModal = function (mode = "login") {
  setAuthMode(mode);
  document.getElementById("authError").textContent = "";
  document.getElementById("authModal").classList.add("open");
};

window.closeAuthModal = function () {
  document.getElementById("authModal").classList.remove("open");
};

window.setAuthMode = function (mode) {
  authMode = mode;
  document.getElementById("modeLoginBtn").classList.toggle("active", mode === "login");
  document.getElementById("modeSignupBtn").classList.toggle("active", mode === "signup");
  document.getElementById("authUsername").style.display = mode === "signup" ? "block" : "none";
  document.getElementById("authTitle").textContent = mode === "signup" ? "Create Account" : "Log In to GramClone";
  document.getElementById("authSubmitBtn").textContent = mode === "signup" ? "Sign Up" : "Log In";
};

window.submitAuth = async function (event) {
  event.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const username = document.getElementById("authUsername").value.trim();
  const errorBox = document.getElementById("authError");
  const btn = document.getElementById("authSubmitBtn");

  errorBox.textContent = "";
  btn.disabled = true;

  try {
    if (authMode === "signup") {
      if (!username) {
        errorBox.textContent = "Please choose a username.";
        btn.disabled = false;
        return;
      }
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: username });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    closeAuthModal();
  } catch (err) {
    errorBox.textContent = err.message.replace("Firebase: ", "");
  } finally {
    btn.disabled = false;
  }
};

// POST / STORY UPLOAD TO CLOUDINARY + FIRESTORE
window.handleCreateClick = function (type = "post") {
  if (!currentUser) {
    openAuthModal("login");
    return;
  }
  setUploadType(type);
  document.getElementById("uploadStatus").textContent = "";
  document.getElementById("uploadModal").classList.add("open");
};

window.closeUploadModal = function () {
  document.getElementById("uploadModal").classList.remove("open");
  document.getElementById("mediaPreview").innerHTML = "";
  document.getElementById("captionInput").value = "";
  document.getElementById("fileLabel").textContent = "Click to choose a Photo or Short Video";
  selectedFile = null;
};

window.setUploadType = function (type) {
  uploadType = type;
  document.getElementById("typePostBtn").classList.toggle("active", type === "post");
  document.getElementById("typeStoryBtn").classList.toggle("active", type === "story");
  document.getElementById("captionInput").style.display = type === "post" ? "block" : "none";
};

window.previewSelectedMedia = function (event) {
  const file = event.target.files[0];
  if (!file) return;

  selectedFile = file;
  selectedMediaType = file.type.startsWith("video/") ? "video" : "image";
  document.getElementById("fileLabel").textContent = file.name;

  const previewUrl = URL.createObjectURL(file);
  const preview = document.getElementById("mediaPreview");
  preview.innerHTML =
    selectedMediaType === "video"
      ? `<video src="${previewUrl}" controls muted></video>`
      : `<img src="${previewUrl}" alt="Preview" />`;
};

async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
    { method: "POST", body: formData }
  );

  if (!res.ok) throw new Error("Cloudinary upload failed.");
  const data = await res.json();
  return data.secure_url;
}

window.publishItem = async function () {
  if (!currentUser) return openAuthModal("login");
  if (!selectedFile) {
    alert("Please select a photo or video first.");
    return;
  }

  const btn = document.getElementById("publishBtn");
  const status = document.getElementById("uploadStatus");
  const caption = document.getElementById("captionInput").value.trim();
  const username = currentUser.displayName || currentUser.email.split("@")[0];

  btn.disabled = true;
  status.textContent = "Uploading media to cloud...";

  try {
    const mediaUrl = await uploadToCloudinary(selectedFile);
    status.textContent = "Saving post...";

    if (uploadType === "story") {
      await addDoc(collection(db, "stories"), {
        uid: currentUser.uid,
        username,
        mediaType: selectedMediaType,
        mediaUrl,
        createdAt: Date.now()
      });
    } else {
      await addDoc(collection(db, "posts"), {
        uid: currentUser.uid,
        username,
        mediaType: selectedMediaType,
        mediaUrl,
        caption,
        likedBy: [],
        comments: [],
        createdAt: Date.now()
      });
    }

    closeUploadModal();
  } catch (err) {
    status.textContent = "Upload error: " + err.message;
  } finally {
    btn.disabled = false;
  }
};

// LIKES, COMMENTS & DELETE
window.toggleLike = async function (postId) {
  if (!currentUser) return openAuthModal("login");
  const post = posts.find((p) => p.id === postId);
  if (!post) return;

  const isLiked = (post.likedBy || []).includes(currentUser.uid);
  await updateDoc(doc(db, "posts", postId), {
    likedBy: isLiked ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
  });
};

window.doubleClickLike = async function (postId, wrapper) {
  if (!currentUser) return openAuthModal("login");
  const post = posts.find((p) => p.id === postId);
  if (post && !(post.likedBy || []).includes(currentUser.uid)) {
    await updateDoc(doc(db, "posts", postId), {
      likedBy: arrayUnion(currentUser.uid)
    });
  }
  const burst = wrapper.querySelector(".heart-burst");
  if (burst) {
    burst.classList.add("show");
    setTimeout(() => burst.classList.remove("show"), 650);
  }
};

window.focusComment = function (postId) {
  const input = document.getElementById(`comment-${postId}`);
  if (input) input.focus();
};

window.addComment = async function (event, postId) {
  event.preventDefault();
  if (!currentUser) return openAuthModal("login");

  const input = document.getElementById(`comment-${postId}`);
  const text = input.value.trim();
  if (!text) return;

  const username = currentUser.displayName || currentUser.email.split("@")[0];
  input.value = "";

  await updateDoc(doc(db, "posts", postId), {
    comments: arrayUnion({ user: username, text })
  });
};

window.deletePost = async function (postId) {
  if (confirm("Delete this post?")) {
    await deleteDoc(doc(db, "posts", postId));
  }
};

// STORY VIEWER
window.viewStory = function (index) {
  const story = stories[index];
  if (!story) return;

  const viewer = document.getElementById("storyViewer");
  const mediaBox = document.getElementById("storyViewerMedia");
  const fill = document.getElementById("storyProgressFill");

  document.getElementById("storyViewerUser").textContent = `@${story.username}`;
  mediaBox.innerHTML =
    story.mediaType === "video"
      ? `<video src="${story.mediaUrl}" autoplay playsinline></video>`
      : `<img src="${story.mediaUrl}" alt="Story" />`;

  viewer.classList.add("open");
  fill.style.transition = "none";
  fill.style.width = "0%";
  requestAnimationFrame(() => {
    fill.style.transition = "width 4s linear";
    fill.style.width = "100%";
  });

  clearTimeout(storyTimer);
  storyTimer = setTimeout(closeStoryViewer, 4100);
};

window.closeStoryViewer = function () {
  clearTimeout(storyTimer);
  document.getElementById("storyViewer").classList.remove("open");
  document.getElementById("storyViewerMedia").innerHTML = "";
};

window.closeModalOnBackdrop = function (event, modalId) {
  if (event.target.id === modalId) {
    if (modalId === "uploadModal") closeUploadModal();
    if (modalId === "storyViewer") closeStoryViewer();
    if (modalId === "authModal") closeAuthModal();
  }
};

window.toggleTheme = function () {
  document.body.classList.toggle("dark");
};