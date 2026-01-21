import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getFirestore, collection, addDoc, getDocs, onSnapshot,
    deleteDoc, doc, updateDoc, writeBatch, query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
// YENİ: Auth kitabxanası
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// --- 1. FIREBASE KONFİQURASİYA ---
// Bu API Key-lərin görünməsi normaldır, çünki biz yuxarıda Security Rules ilə bazanı qoruduq.
const firebaseConfig = {
    apiKey: "AIzaSyB7axEohsWRCeFNAwEkFdir6xuC0reJ5Ns",
    authDomain: "family-shop-21fea.firebaseapp.com",
    projectId: "family-shop-21fea",
    storageBucket: "family-shop-21fea.firebasestorage.app",
    messagingSenderId: "396296419642",
    appId: "1:396296419642:web:dbeb1e07c85eb64175f803",
    measurementId: "G-3J6BJMXKZ2"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app); // Auth sistemini işə saldıq

// --- 2. GLOBAL DƏYİŞƏNLƏR ---
let cart = [];
let allProducts = [];
let currentCategory = 'all';
// DİQQƏT: ADMIN_PASS DƏYİŞƏNİ SİLİNDİ! ARTIQ TƏHLÜKƏSİZDİR.

// --- 3. TOAST SİSTEMİ ---
function showToast(msg, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    const color = type === 'error' ? 'bg-red-500' : 'bg-gray-900';
    div.className = `${color} text-white px-6 py-4 rounded-2xl shadow-xl flex items-center gap-3 backdrop-blur-md z-[9999] fade-in-up pointer-events-auto`;
    div.innerHTML = `<span class="font-medium text-sm">${msg}</span>`;
    container.appendChild(div);
    setTimeout(() => div.remove(), 3000);
}

// --- 4. MODAL SİSTEMİ ---
window.closeConfirm = () => { document.getElementById('confirm-modal').classList.add('hidden'); };
function showCustomConfirm(msg, callback) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-text').innerText = msg;
    modal.classList.remove('hidden');
    const yesBtn = document.getElementById('confirm-yes-btn');
    const newBtn = yesBtn.cloneNode(true);
    yesBtn.parentNode.replaceChild(newBtn, yesBtn);
    newBtn.addEventListener('click', () => { callback(); window.closeConfirm(); });
}

// --- 5. ROUTER ---
if (document.getElementById('admin-dashboard')) {
    initAdmin();
} else {
    initClient();
}

// ==============================================
// 6. ADMIN LOGIC (FIREBASE AUTH İLƏ)
// ==============================================
function initAdmin() {
    console.log("Admin Paneli - Təhlükəsiz Rejim");

    // LOGIN FORMUNU DƏYİŞİRİK (Email tələb etmək üçün)
    const passInput = document.getElementById('admin-pass');
    if (passInput) {
        passInput.type = "email";
        passInput.placeholder = "Email (admin@familyshop.az)";
        // Şifrə üçün ikinci input yaradaq (dinamik olaraq)
        if (!document.getElementById('admin-real-pass')) {
            const realPassInput = document.createElement('input');
            realPassInput.type = "password";
            realPassInput.id = "admin-real-pass";
            realPassInput.placeholder = "Şifrə";
            realPassInput.className = passInput.className + " mt-2"; // Eyni stili veririk
            passInput.parentNode.insertBefore(realPassInput, passInput.nextSibling);
        }
    }

    // AUTH STATE LISTENER (Giriş edilibmi?)
    onAuthStateChanged(auth, (user) => {
        if (user) {
            // İstifadəçi giriş edib
            document.getElementById('login-container').classList.add('hidden');
            document.getElementById('admin-dashboard').classList.remove('hidden');
            loadAdminProducts(); // Məlumatları gətir
        } else {
            // Çıxış edilib
            document.getElementById('login-container').classList.remove('hidden');
            document.getElementById('admin-dashboard').classList.add('hidden');
        }
    });

    // YENİ LOGIN FUNKSİYASI
    window.checkAdminLogin = () => {
        const email = document.getElementById('admin-pass').value;
        const password = document.getElementById('admin-real-pass').value;

        signInWithEmailAndPassword(auth, email, password)
            .then((userCredential) => {
                showToast("Xoş gəldiniz!");
                // onAuthStateChanged avtomatik yönləndirəcək
            })
            .catch((error) => {
                console.error(error);
                showToast("Giriş uğursuz: " + error.message, "error");
            });
    };

    // YENİ LOGOUT FUNKSİYASI
    window.adminLogout = () => {
        if (confirm("Çıxış etmək istəyirsiniz?")) {
            signOut(auth).then(() => {
                window.location.reload();
            });
        }
    };

    // ... QALAN ADMIN FUNKSİYALARI EYNİDİR ...
    window.switchTab = (tab) => {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
        document.getElementById(`tab-${tab}`).classList.remove('hidden');
        if (tab === 'orders') loadOrders();
    };

    window.addProduct = async () => {
        const name = document.getElementById('prod-name').value;
        const price = parseFloat(document.getElementById('prod-price').value);
        const cat = document.getElementById('prod-cat').value;
        const img = document.getElementById('prod-img').value || "https://placehold.co/400x400?text=No+Image";
        if (!name || !price) return showToast("Ad və Qiymət mütləqdir", "error");
        try { await addDoc(collection(db, "products"), { name, price, cat, img, createdAt: serverTimestamp() }); showToast("Əlavə olundu"); } catch (e) { showToast(e.message, "error"); }
    };

    window.deleteProduct = (id) => showCustomConfirm("Silinsin?", async () => { await deleteDoc(doc(db, "products", id)); showToast("Silindi"); });

    window.openEditModal = (id, name, price, cat, img) => {
        document.getElementById('edit-modal').classList.remove('hidden');
        document.getElementById('edit-id').value = id;
        document.getElementById('edit-name').value = name;
        document.getElementById('edit-price').value = price;
        document.getElementById('edit-cat').value = cat;
        document.getElementById('edit-img').value = img;
    };
    window.closeEditModal = () => document.getElementById('edit-modal').classList.add('hidden');
    window.saveEdit = async () => {
        const id = document.getElementById('edit-id').value;
        try { await updateDoc(doc(db, "products", id), { name: document.getElementById('edit-name').value, price: parseFloat(document.getElementById('edit-price').value), cat: document.getElementById('edit-cat').value, img: document.getElementById('edit-img').value }); showToast("Yadda saxlanıldı"); window.closeEditModal(); } catch (e) { showToast("Xəta", "error"); }
    };

    function loadAdminProducts() {
        const list = document.getElementById('admin-product-list'); if (!list) return;
        onSnapshot(collection(db, "products"), (snap) => {
            list.innerHTML = "";
            snap.forEach(d => {
                const p = d.data();
                const safeName = p.name.replace(/'/g, "\\'"); const safeImg = p.img.replace(/'/g, "\\'");
                list.innerHTML += `
                    <div class="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-col group relative hover:-translate-y-1 transition duration-300">
                        <div class="relative h-40 mb-3 rounded-xl overflow-hidden bg-gray-50"><img src="${p.img}" class="w-full h-full object-cover" onerror="this.src='https://placehold.co/400x400?text=No+Image'"></div>
                        <div class="flex-1"><span class="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-1">${p.cat}</span><h4 class="font-bold text-gray-800 text-sm line-clamp-1 mb-1">${p.name}</h4><div class="flex items-center gap-2"><span class="text-pink-600 font-bold">${p.price} ₼</span>${p.oldPrice ? `<span class="text-xs text-gray-400 line-through">${p.oldPrice} ₼</span>` : ''}</div></div>
                        <div class="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                            <button onclick="window.openEditModal('${d.id}', '${safeName}', ${p.price}, '${p.cat}', '${safeImg}')" class="flex-1 bg-blue-50 text-blue-600 py-2 rounded-lg text-xs font-bold">Düzəlt</button>
                            <button onclick="window.deleteProduct('${d.id}')" class="flex-1 bg-red-50 text-red-600 py-2 rounded-lg text-xs font-bold">Sil</button>
                        </div>
                    </div>`;
            });
        });
    }

    window.loadOrders = () => {
        const oList = document.getElementById('orders-list'); const totalDisplay = document.getElementById('total-sales-display');
        onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc")), (snap) => {
            oList.innerHTML = ""; let totalSales = 0;
            if (snap.empty) { oList.innerHTML = '<tr><td colspan="5" class="p-8 text-center text-gray-400">Sifariş yoxdur</td></tr>'; if (totalDisplay) totalDisplay.innerText = "0.00 ₼"; return; }
            snap.forEach(d => {
                const o = { id: d.id, ...d.data() }; if (o.isPaid) totalSales += o.total;
                oList.innerHTML += `<tr class="hover:bg-gray-50 border-b text-sm"><td class="px-6 py-4">${new Date(o.createdAt?.seconds * 1000).toLocaleDateString()}</td><td class="px-6 py-4 font-bold">${o.phone}</td><td class="px-6 py-4 text-center font-bold">${o.total.toFixed(2)} ₼</td><td class="px-6 py-4 text-center"><input type="checkbox" ${o.isPaid ? 'checked' : ''} onchange="window.togglePayment('${o.id}', this.checked)"></td><td class="px-6 py-4 text-center"><button onclick="window.deleteOrder('${o.id}')" class="text-red-500"><i class="fas fa-trash"></i></button></td></tr>`;
            });
            if (totalDisplay) totalDisplay.innerText = totalSales.toFixed(2) + " ₼";
        });
    };
    window.togglePayment = async (id, status) => { await updateDoc(doc(db, "orders", id), { isPaid: status }); showToast(status ? "Ödənildi" : "Ləğv edildi"); };
    window.deleteOrder = (id) => showCustomConfirm("Silinsin?", async () => await deleteDoc(doc(db, "orders", id)));

    window.applyBulkDiscount = () => {
        const cat = document.getElementById('discount-cat').value; const percent = parseFloat(document.getElementById('discount-percent').value);
        if (!percent) return showToast("Faiz daxil edin", "error");
        showCustomConfirm("Əminsiniz?", async () => {
            const snap = await getDocs(query(collection(db, "products"), where("cat", "==", cat)));
            const batch = writeBatch(db);
            snap.forEach(d => { const data = d.data(); const op = data.oldPrice || data.price; const np = op - (op * percent / 100); batch.update(doc(db, "products", d.id), { price: parseFloat(np.toFixed(2)), oldPrice: op }); });
            await batch.commit(); showToast("Hazır!");
        });
    };
}

// ==============================================
// 7. CLIENT LOGIC (Sənin köhnə kodunla eyni)
// ==============================================
function initClient() {
    const grid = document.getElementById('products-grid');
    const loader = document.getElementById('loader');
    const empty = document.getElementById('empty-state');
    const cartModal = document.getElementById('cart-modal');
    const cartContent = document.getElementById('cart-content');

    onSnapshot(collection(db, "products"), (snap) => {
        allProducts = [];
        snap.forEach(d => { const dt = d.data(); allProducts.push({ id: d.id, ...dt, cat: dt.cat?.toLowerCase() || 'digər', name: dt.name || 'Adsız' }); });
        if (loader) loader.style.display = 'none';
        renderFiltered();
    });

    window.toggleCatalog = () => { const m = document.querySelector('aside'); m.classList.toggle('hidden'); m.classList.toggle('block'); };
    window.filterCategory = (cat) => { currentCategory = cat.toLowerCase(); renderFiltered(); };
    window.filterProducts = () => { renderFiltered(); };

    function renderFiltered() {
        const term = document.getElementById('search-input')?.value.toLowerCase() || "";
        const res = allProducts.filter(p => (currentCategory === 'all' || p.cat === currentCategory) && p.name.toLowerCase().includes(term));
        grid.innerHTML = "";
        if (res.length === 0) { grid.classList.add('hidden'); if (empty) { empty.classList.remove('hidden'); empty.classList.add('flex'); } return; }
        grid.classList.remove('hidden'); if (empty) { empty.classList.add('hidden'); empty.classList.remove('flex'); }

        res.forEach(p => {
            let priceHtml = `<span class="text-gray-900 font-bold text-lg">${p.price} ₼</span>`;
            if (p.oldPrice && p.price < p.oldPrice) priceHtml = `<div class="text-right"><span class="text-xs line-through text-gray-400 block">${p.oldPrice} ₼</span><span class="text-red-500 font-bold text-xl">${p.price} ₼</span></div>`;

            grid.innerHTML += `<div class="glass rounded-3xl p-4 relative group hover:shadow-xl transition flex flex-col h-full cursor-pointer" onclick="window.addToCart('${p.id}')"><div class="h-40 bg-white mb-3 flex items-center justify-center"><img src="${p.img}" class="max-h-full object-contain" onerror="this.src='https://placehold.co/400?text=No+Image'"></div><div><p class="text-xs text-gray-400 font-bold uppercase">${p.cat}</p><h3 class="font-bold text-sm mb-1 line-clamp-2">${p.name}</h3><div class="border-t pt-2 mt-auto">${priceHtml}</div></div></div>`;
        });
    }

    window.toggleCart = () => {
        if (cartModal.classList.contains('hidden')) { cartModal.classList.remove('hidden'); setTimeout(() => { cartModal.classList.remove('opacity-0'); cartContent.classList.remove('translate-x-full'); }, 10); }
        else { cartModal.classList.add('opacity-0'); cartContent.classList.add('translate-x-full'); setTimeout(() => cartModal.classList.add('hidden'), 300); }
        renderCart();
    };
    window.addToCart = (id) => { const p = allProducts.find(x => x.id === id), ex = cart.find(x => x.id === id); if (ex) ex.qty++; else cart.push({ ...p, qty: 1 }); updateCount(); showToast("Səbətə atıldı"); };
    window.removeFromCart = (id) => { cart = cart.filter(x => x.id !== id); updateCount(); renderCart(); };
    function updateCount() { const c = cart.reduce((a, b) => a + b.qty, 0); const el = document.getElementById('cart-count'); el.innerText = c; c > 0 ? el.classList.remove('scale-0') : el.classList.add('scale-0'); }
    function renderCart() {
        const ct = document.getElementById('cart-items'); if (!ct) return;
        let tot = 0, h = "";
        cart.forEach(i => { tot += i.price * i.qty; h += `<div class="flex gap-3 bg-white p-3 rounded-xl border items-center"><img src="${i.img}" class="w-12 h-12 rounded object-cover"><div class="flex-1"><div class="font-bold text-sm line-clamp-1">${i.name}</div><div class="text-xs text-gray-500">${i.qty} x ${i.price}</div></div><div class="font-bold">${(i.price * i.qty).toFixed(2)}</div><button onclick="window.removeFromCart('${i.id}')" class="text-red-500 ml-2"><i class="fas fa-trash"></i></button></div>`; });
        ct.innerHTML = h || '<p class="text-center text-gray-400 mt-10">Boşdur</p>'; document.getElementById('cart-total').innerText = tot.toFixed(2) + " ₼";
    }
    window.checkout = async () => {
        if (cart.length == 0) return showToast("Səbət boşdur", "error");
        const ph = document.getElementById('customer-phone').value; if (!ph) return showToast("Nömrə yazın", "error");
        try { await addDoc(collection(db, "orders"), { phone: ph, items: cart, total: cart.reduce((a, b) => a + b.price * b.qty, 0), isPaid: false, createdAt: serverTimestamp() }); showToast("Sifariş alındı"); cart = []; updateCount(); window.toggleCart(); } catch (e) { console.error(e); }
    };
}