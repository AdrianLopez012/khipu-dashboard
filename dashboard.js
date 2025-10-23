// ========================================
// CONFIGURACIÓN DE FIREBASE
// ========================================
const firebaseConfig = {
    apiKey: 'AIzaSyBx2iHNaKHu_79g5Fy-si0Hg5DuR-RBAOU',
    authDomain: 'khipu-917f0.firebaseapp.com',
    projectId: 'khipu-917f0',
    storageBucket: 'khipu-917f0.firebasestorage.app',
    messagingSenderId: '1041996320503',
    appId: '1:1041996320503:web:dashboard001'
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ========================================
// VARIABLES GLOBALES
// ========================================
let currentUser = null;
let userDevices = [];

// ========================================
// ELEMENTOS DEL DOM
// ========================================
const loginScreen = document.getElementById('loginScreen');
const dashboardScreen = document.getElementById('dashboardScreen');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const userEmail = document.getElementById('userEmail');
const loadingDevices = document.getElementById('loadingDevices');
const devicesContainer = document.getElementById('devicesContainer');
const devicesList = document.getElementById('devicesList');
const noDevices = document.getElementById('noDevices');

// ========================================
// LISTENER DE AUTENTICACIÓN
// ========================================
auth.onAuthStateChanged((user) => {
    if (user) {
        currentUser = user;
        showDashboard();
        loadUserDevices(user.uid);
    } else {
        currentUser = null;
        showLogin();
    }
});

// ========================================
// LOGIN
// ========================================
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    loginBtn.disabled = true;
    loginBtn.textContent = 'Iniciando sesión...';
    hideError();

    try {
        await auth.signInWithEmailAndPassword(email, password);
        // El listener onAuthStateChanged se encargará del resto
    } catch (error) {
        console.error('Error de login:', error);
        showError(getErrorMessage(error.code));
        loginBtn.disabled = false;
        loginBtn.textContent = 'Iniciar Sesión';
    }
});

// ========================================
// LOGOUT
// ========================================
logoutBtn.addEventListener('click', async () => {
    try {
        await auth.signOut();
    } catch (error) {
        console.error('Error al cerrar sesión:', error);
        alert('Error al cerrar sesión');
    }
});

// ========================================
// CARGAR DISPOSITIVOS DEL USUARIO
// ========================================
async function loadUserDevices(userId) {
    loadingDevices.style.display = 'block';
    devicesContainer.style.display = 'none';

    try {
        const snapshot = await db.collection('devices')
            .where('userId', '==', userId)
            .get();

        userDevices = [];
        snapshot.forEach((doc) => {
            userDevices.push({
                id: doc.id,
                ...doc.data()
            });
        });

        loadingDevices.style.display = 'none';
        devicesContainer.style.display = 'block';

        if (userDevices.length === 0) {
            devicesList.innerHTML = '';
            noDevices.style.display = 'block';
        } else {
            noDevices.style.display = 'none';
            renderDevices();
        }
    } catch (error) {
        console.error('Error cargando dispositivos:', error);
        loadingDevices.style.display = 'none';
        alert('Error al cargar dispositivos: ' + error.message);
    }
}

// ========================================
// RENDERIZAR LISTA DE DISPOSITIVOS
// ========================================
function renderDevices() {
    devicesList.innerHTML = userDevices.map((device, index) => {
        const lastActivity = device.lastActivityAt
            ? new Date(device.lastActivityAt).toLocaleString('es-PE')
            : 'Nunca';

        const isLocked = device.isLocked === true;
        const statusClass = isLocked ? 'status-locked' : 'status-active';
        const statusIcon = isLocked ? '🔒' : '🔓';
        const statusText = isLocked ? 'Bloqueado' : 'Activo';

        return `
            <div class="device-card">
                <div class="device-header">
                    <h3>${device.deviceName || 'Dispositivo ' + (index + 1)}</h3>
                    <span class="device-status ${statusClass}">
                        ${statusIcon} ${statusText}
                    </span>
                </div>

                <div class="device-info">
                    <p><strong>ID:</strong> ${device.deviceId.substring(0, 16)}...</p>
                    <p><strong>Última actividad:</strong> ${lastActivity}</p>
                    <p><strong>FCM Token:</strong> ${device.fcmToken ? '✅ Configurado' : '❌ No disponible'}</p>
                </div>

                <div class="device-actions">
                    <button
                        class="btn btn-danger"
                        onclick="lockDevice('${device.deviceId}')"
                        ${isLocked ? 'disabled' : ''}
                    >
                        🔒 BLOQUEAR DISPOSITIVO
                    </button>

                    <button
                        class="btn btn-success"
                        onclick="unlockDevice('${device.deviceId}')"
                        ${!isLocked ? 'disabled' : ''}
                    >
                        🔓 DESBLOQUEAR
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// ========================================
// BLOQUEAR DISPOSITIVO
// ========================================
async function lockDevice(deviceId) {
    if (!confirm('⚠️ ¿Estás seguro de que quieres BLOQUEAR este dispositivo?\n\nEl dispositivo se bloqueará inmediatamente y requerirá triple autenticación para desbloquearse.')) {
        return;
    }

    try {
        // Actualizar el documento de comandos en Firestore
        await db.collection('devices')
            .doc(deviceId)
            .collection('commands')
            .doc('remote_lock')
            .set({
                action: 'lock',
                timestamp: new Date().toISOString(),
                triggeredBy: currentUser.email,
                triggeredAt: firebase.firestore.FieldValue.serverTimestamp()
            });

        // Actualizar el estado del dispositivo
        await db.collection('devices')
            .doc(deviceId)
            .update({
                isLocked: true
            });

        alert('✅ Comando de bloqueo enviado exitosamente.\n\nEl dispositivo se bloqueará en 1-2 segundos.');

        // Recargar dispositivos
        loadUserDevices(currentUser.uid);
    } catch (error) {
        console.error('Error bloqueando dispositivo:', error);
        alert('❌ Error al enviar comando de bloqueo: ' + error.message);
    }
}

// ========================================
// DESBLOQUEAR DISPOSITIVO
// ========================================
async function unlockDevice(deviceId) {
    if (!confirm('¿Deseas DESBLOQUEAR este dispositivo?')) {
        return;
    }

    try {
        // Actualizar el documento de comandos en Firestore
        await db.collection('devices')
            .doc(deviceId)
            .collection('commands')
            .doc('remote_lock')
            .set({
                action: 'unlock',
                timestamp: new Date().toISOString(),
                triggeredBy: currentUser.email,
                triggeredAt: firebase.firestore.FieldValue.serverTimestamp()
            });

        // Actualizar el estado del dispositivo
        await db.collection('devices')
            .doc(deviceId)
            .update({
                isLocked: false
            });

        alert('✅ Comando de desbloqueo enviado.\n\nEl dispositivo se desbloqueará en 1-2 segundos.');

        // Recargar dispositivos
        loadUserDevices(currentUser.uid);
    } catch (error) {
        console.error('Error desbloqueando dispositivo:', error);
        alert('❌ Error al enviar comando de desbloqueo: ' + error.message);
    }
}

// ========================================
// NAVEGACIÓN DE PANTALLAS
// ========================================
function showLogin() {
    loginScreen.style.display = 'flex';
    dashboardScreen.style.display = 'none';
    loginForm.reset();
    hideError();
}

function showDashboard() {
    loginScreen.style.display = 'none';
    dashboardScreen.style.display = 'block';
    userEmail.textContent = currentUser.email;
}

// ========================================
// MANEJO DE ERRORES
// ========================================
function showError(message) {
    loginError.textContent = message;
    loginError.style.display = 'block';
}

function hideError() {
    loginError.style.display = 'none';
}

function getErrorMessage(errorCode) {
    const errors = {
        'auth/invalid-email': 'Email inválido',
        'auth/user-disabled': 'Usuario deshabilitado',
        'auth/user-not-found': 'Usuario no encontrado',
        'auth/wrong-password': 'Contraseña incorrecta',
        'auth/invalid-credential': 'Credenciales inválidas. Verifica tu email y contraseña.',
        'auth/too-many-requests': 'Demasiados intentos. Intenta más tarde',
        'auth/network-request-failed': 'Error de red. Verifica tu conexión',
    };

    return errors[errorCode] || 'Error de autenticación: ' + errorCode;
}

// ========================================
// LOG DE DEPURACIÓN
// ========================================
console.log('✅ Dashboard de Khipu iniciado');
console.log('📡 Firebase configurado para proyecto:', firebaseConfig.projectId);
