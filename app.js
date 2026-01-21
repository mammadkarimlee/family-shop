import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getFirestore, collection, addDoc, getDocs, onSnapshot,
    deleteDoc, doc, updateDoc, writeBatch, query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import {
    getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// --- 1. CONFIG ---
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
const auth = getAuth(app);

// --- 2. GLOBAL VARIABLES ---
let cart = [];
let allProducts = [];
let currentCategory = 'all';

// --- 3. UTILS ---
function showToast(msg, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    const color = type === 'error' ? 'bg-red-600' : 'bg-gray-900';
    div.className = `${color} text-white px-6 py-4 rounded-2xl shadow-xl flex items-center gap-3 backdrop-blur-md z-[9999] fade-in-up pointer-events-auto`;
    div.innerHTML = `<span class="font-medium text-sm">${msg}</span>`;
    container.appendChild(div);
    setTimeout(() => div.remove(), 3000);
}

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

// --- 4. ROUTER ---
if (document.getElementById('admin-dashboard')) {
    initAdmin();
} else {
    initClient();
}

// ==============================================
// 5. ADMIN LOGIC (RESPONSIVE + SECURE)
// ==============================================
function initAdmin() {
    console.log("🔒 Admin Panel Loaded");

    // AUTH LISTENER
    onAuthStateChanged(auth, (user) => {
        if (user) {
            document.getElementById('login-container').classList.add('hidden');
            document.getElementById('admin-dashboard').classList.remove('hidden');
            loadAdminProducts();
        } else {
            document.getElementById('login-container').classList.remove('hidden');
            document.getElementById('admin-dashboard').classList.add('hidden');
        }
    });

    // LOGIN
    window.checkAdminLogin = () => {
        const email = document.getElementById('admin-email').value;
        const password = document.getElementById('admin-pass').value;
        if (!email || !password) return showToast("Məlumatları doldurun", "error");

        signInWithEmailAndPassword(auth, email, password)
            .then(() => showToast("Xoş gəldiniz!"))
            .catch((e) => showToast("Giriş xətası: " + e.message, "error"));
    };

    // LOGOUT
    window.adminLogout = () => {
        if (confirm("Çıxış etmək istəyirsiniz?")) {
            signOut(auth).then(() => location.reload());
        }
    };

    // TAB SWITCHING (RESPONSIVE FIX)
    window.switchTab = (tab) => {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
        document.getElementById(`tab-${tab}`).classList.remove('hidden');

        // Mobil görüntüdə menyunu avtomatik bağla
        if (window.innerWidth < 1024) {
            document.getElementById('sidebar').classList.add('-translate-x-full');
        }

        if (tab === 'orders') loadOrders();
    };

    // --- PRODUCTS ---
    window.addProduct = async () => {
        const name = document.getElementById('prod-name').value;
        const price = parseFloat(document.getElementById('prod-price').value);
        const cat = document.getElementById('prod-cat').value;
        const img = document.getElementById('prod-img').value || "https://placehold.co/400x400?text=No+Image";
        if (!name || !price) return showToast("Ad və Qiymət vacibdir", "error");
        try { await addDoc(collection(db, "products"), { name, price, cat, img, createdAt: serverTimestamp() }); showToast("Məhsul əlavə edildi"); } catch (e) { showToast(e.message, "error"); }
    };

    window.deleteProduct = (id) => showCustomConfirm("Bu məhsulu silmək istədiyinizə əminsiniz?", async () => { await deleteDoc(doc(db, "products", id)); showToast("Silindi"); });

    // EDIT MODAL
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
        try {
            await updateDoc(doc(db, "products", id), {
                name: document.getElementById('edit-name').value,
                price: parseFloat(document.getElementById('edit-price').value),
                cat: document.getElementById('edit-cat').value,
                img: document.getElementById('edit-img').value
            });
            showToast("Yadda saxlanıldı"); window.closeEditModal();
        } catch (e) { showToast("Xəta", "error"); }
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
                        <div class="flex-1">
                            <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wide block mb-1">${p.cat}</span>
                            <h4 class="font-bold text-gray-800 text-sm line-clamp-1 mb-1">${p.name}</h4>
                            <div class="flex items-center gap-2"><span class="text-pink-600 font-bold">${p.price} ₼</span>${p.oldPrice ? `<span class="text-xs text-gray-400 line-through">${p.oldPrice} ₼</span>` : ''}</div>
                        </div>
                        <div class="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                            <button onclick="window.openEditModal('${d.id}', '${safeName}', ${p.price}, '${p.cat}', '${safeImg}')" class="flex-1 bg-blue-50 text-blue-600 py-2 rounded-lg text-xs font-bold hover:bg-blue-600 hover:text-white transition">Düzəlt</button>
                            <button onclick="window.deleteProduct('${d.id}')" class="flex-1 bg-red-50 text-red-600 py-2 rounded-lg text-xs font-bold hover:bg-red-600 hover:text-white transition">Sil</button>
                        </div>
                    </div>`;
            });
        });
    }

    // --- WHATSAPP DUAL SENDER ---
    window.openWhatsAppModal = (phone, items, total) => {
        document.getElementById('wa-phone').value = phone;
        document.getElementById('wa-items').value = items;
        document.getElementById('wa-total').value = total;
        document.getElementById('whatsapp-modal').classList.remove('hidden');
    };

    window.sendVia = (person) => {
        const phone = document.getElementById('wa-phone').value;
        const items = document.getElementById('wa-items').value;
        const total = document.getElementById('wa-total').value;

        const senderName = person === 'esmira' ? 'Esmira Kərimli' : 'Səidə Əsədova';

        const msg = `Salam! Dəyərli *Family Shop* müştərisi! 🌸%0A%0A` +
            `Sifarişiniz təsdiqləndi:%0A` +
            `🛍️ *${items}*%0A` +
            `--------------------------------%0A` +
            `💳 *Məbləğ: ${total} AZN*%0A%0A` +
            `Hörmətlə, ${senderName}.%0A` +
            `Təşəkkür edirik! ❤️`;

        window.open(`https://wa.me/${phone}?text=${msg}`, '_blank');
        document.getElementById('whatsapp-modal').classList.add('hidden');
    };

    window.loadOrders = () => {
        const oList = document.getElementById('orders-list'); const totalDisplay = document.getElementById('total-sales-display');
        onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc")), (snap) => {
            oList.innerHTML = ""; let totalSales = 0;
            if (snap.empty) { oList.innerHTML = '<tr><td colspan="5" class="p-8 text-center text-gray-400">Sifariş yoxdur</td></tr>'; if (totalDisplay) totalDisplay.innerText = "0.00 ₼"; return; }
            snap.forEach(d => {
                const o = { id: d.id, ...d.data() }; if (o.isPaid) totalSales += o.total;
                const itemsStr = o.items.map(i => `${i.name} (${i.qty})`).join(", ");
                oList.innerHTML += `
                    <tr class="hover:bg-gray-50 border-b text-sm transition">
                        <td class="px-6 py-4 text-gray-500">${new Date(o.createdAt?.seconds * 1000).toLocaleDateString("az-AZ")}</td>
                        <td class="px-6 py-4 font-bold text-gray-800">${o.phone}</td>
                        <td class="px-6 py-4 font-bold text-gray-800 text-center">${o.total.toFixed(2)} ₼</td>
                        <td class="px-6 py-4 text-center"><input type="checkbox" ${o.isPaid ? 'checked' : ''} onchange="window.togglePayment('${o.id}', this.checked)" class="w-5 h-5 accent-green-500 cursor-pointer"></td>
                        <td class="px-6 py-4 text-center flex justify-center gap-2">
                            <button onclick="window.openWhatsAppModal('${o.phone}', '${itemsStr}', '${o.total}')" class="bg-green-100 text-green-700 w-8 h-8 rounded-full hover:bg-green-500 hover:text-white transition flex items-center justify-center"><i class="fab fa-whatsapp"></i></button>
                            <button onclick="window.deleteOrder('${o.id}')" class="bg-red-100 text-red-600 w-8 h-8 rounded-full hover:bg-red-600 hover:text-white transition flex items-center justify-center"><i class="fas fa-trash"></i></button>
                        </td>
                    </tr>`;
            });
            if (totalDisplay) totalDisplay.innerText = totalSales.toFixed(2) + " ₼";
        });
    };

    window.togglePayment = async (id, status) => { await updateDoc(doc(db, "orders", id), { isPaid: status }); showToast(status ? "Ödənildi" : "Ləğv edildi"); };
    window.deleteOrder = (id) => showCustomConfirm("Silinsin?", async () => await deleteDoc(doc(db, "orders", id)));
    window.applyBulkDiscount = () => {
        const cat = document.getElementById('discount-cat').value; const percent = parseFloat(document.getElementById('discount-percent').value);
        if (!percent) return showToast("Faiz daxil edin", "error");
        showCustomConfirm("Endirim edilsin?", async () => {
            const snap = await getDocs(query(collection(db, "products"), where("cat", "==", cat)));
            const batch = writeBatch(db);
            snap.forEach(d => { const data = d.data(); const op = data.oldPrice || data.price; const np = op - (op * percent / 100); batch.update(doc(db, "products", d.id), { price: parseFloat(np.toFixed(2)), oldPrice: op }); });
            await batch.commit(); showToast("Hazır!");
        });
    };
}

// ==============================================
// 6. CLIENT LOGIC (YOUR ORIGINAL DESIGN)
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

    window.toggleCart = () => {
        if (cartModal.classList.contains('hidden')) { cartModal.classList.remove('hidden'); setTimeout(() => { cartModal.classList.remove('opacity-0'); cartContent.classList.remove('translate-x-full'); }, 10); }
        else { cartModal.classList.add('opacity-0'); cartContent.classList.add('translate-x-full'); setTimeout(() => cartModal.classList.add('hidden'), 300); }
        renderCart();
    };

    window.filterCategory = (cat) => {
        currentCategory = cat.toLowerCase();
        document.querySelectorAll('.cat-btn').forEach(b => {
            b.classList.remove('active', 'bg-gray-900', 'text-white', 'scale-105');
            b.classList.add('bg-white', 'text-gray-600');
        });
        const activeBtn = event.currentTarget || document.querySelector(`[onclick*="'${cat}'"]`);
        if (activeBtn) {
            activeBtn.classList.remove('bg-white', 'text-gray-600');
            activeBtn.classList.add('active', 'bg-gray-900', 'text-white', 'scale-105');
        }
        renderFiltered();
    };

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

            grid.innerHTML += `
                <div class="glass rounded-3xl p-4 relative group hover:shadow-xl transition flex flex-col h-full cursor-pointer" onclick="window.addToCart('${p.id}')">
                    <div class="h-40 bg-white mb-3 flex items-center justify-center rounded-xl overflow-hidden">
                        <img src="${p.img}" class="max-h-full object-contain" onerror="this.src='https://placehold.co/400x400?text=No+Image'">
                    </div>
                    <div>
                        <p class="text-[10px] text-gray-400 font-bold uppercase mb-1">${p.cat}</p>
                        <h3 class="font-bold text-sm mb-1 line-clamp-2">${p.name}</h3>
                        <div class="border-t pt-2 mt-auto flex justify-between items-center">
                            ${priceHtml}
                            <button class="w-8 h-8 bg-pink-50 text-pink-600 rounded-full flex items-center justify-center hover:bg-pink-600 hover:text-white transition"><i class="fas fa-plus"></i></button>
                        </div>
                    </div>
                </div>`;
        });
    }

    window.addToCart = (id) => { const p = allProducts.find(x => x.id === id), ex = cart.find(x => x.id === id); if (ex) ex.qty++; else cart.push({ ...p, qty: 1 }); updateCount(); showToast("Səbətə əlavə olundu"); };
    window.removeFromCart = (id) => { cart = cart.filter(x => x.id !== id); updateCount(); renderCart(); };
    function updateCount() { const c = cart.reduce((a, b) => a + b.qty, 0); const el = document.getElementById('cart-count'); el.innerText = c; c > 0 ? el.classList.remove('scale-0') : el.classList.add('scale-0'); }

    function renderCart() {
        const c = document.getElementById('cart-items'); if (!c) return; let t = 0, h = "";
        cart.forEach(i => { t += i.price * i.qty; h += `<div class="flex gap-3 bg-white p-3 rounded-xl border items-center"><img src="${i.img}" class="w-12 h-12 rounded object-cover"><div class="flex-1"><div class="font-bold text-sm line-clamp-1">${i.name}</div><div class="text-xs text-gray-500">${i.qty} x ${i.price}</div></div><div class="font-bold">${(i.price * i.qty).toFixed(2)}</div><button onclick="window.removeFromCart('${i.id}')" class="text-red-500 ml-2"><i class="fas fa-trash"></i></button></div>`; });
        c.innerHTML = h || '<p class="text-center text-gray-400 mt-10">Səbət boşdur</p>'; document.getElementById('cart-total').innerText = t.toFixed(2) + " ₼";
    }

    window.checkout = async () => {
        if (cart.length == 0) return showToast("Səbət boşdur", "error");
        const ph = document.getElementById('customer-phone').value; if (!ph || ph.length < 5) return showToast("Nömrə daxil edin", "error");
        try { await addDoc(collection(db, "orders"), { phone: ph, items: cart, total: cart.reduce((a, b) => a + b.price * b.qty, 0), isPaid: false, createdAt: serverTimestamp() }); showToast("Sifariş qeydə alındı!"); cart = []; updateCount(); window.toggleCart(); } catch (e) { console.error(e); }
    };
}