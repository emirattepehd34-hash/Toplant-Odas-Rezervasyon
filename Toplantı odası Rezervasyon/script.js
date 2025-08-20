let reservations = [];

// Sayfa yüklendiğinde verileri yükle
document.addEventListener('DOMContentLoaded', async () => {
    await loadReservations();
    renderTimeline();
    renderReservationList();
    updateRoomStatus();
    updateTime();
    setInterval(updateTime, 1000); // Her saniye saati güncelle
    setInterval(updateNowLine, 60000); // Her dakika now-line'ı güncelle
    renderTimelineHours(); // Saatleri çiz
    updateNowLine(); // İlk now-line konumunu ayarla
});

// Rezervasyonları yükle (JSON + localStorage)
async function loadReservations() {
    try {
        const response = await fetch('reservations.json');
        reservations = await response.json();
        // LocalStorage'dan eklenmiş rezervasyonları ekle
        const stored = localStorage.getItem('reservations');
        if (stored) {
            const additional = JSON.parse(stored);
            console.log('LocalStorage verileri:', additional);
            reservations = [...reservations, ...additional].sort((a, b) => new Date(a.start) - new Date(b.start));
        }
        console.log('Yüklenen rezervasyonlar:', reservations);
    } catch (error) {
        console.error('Rezervasyonlar yüklenemedi:', error);
        openPopup('Hata', 'Rezervasyonlar yüklenirken bir hata oluştu.');
    }
}

// Rezervasyon ekle
function addReservation() {
    const startInput = document.getElementById('start-time').value;
    const endInput = document.getElementById('end-time').value;
    const title = document.getElementById('meeting-title').value.trim();

    if (!startInput || !endInput || !title) {
        openPopup('Hata', 'Tüm alanları doldurun!');
        return;
    }

    const start = startInput + ':00'; // datetime-local saniye ekle
    const end = endInput + ':00';
    const newRes = { start, end, title };

    // Aynı rezervasyonun tekrar eklenmesini önle
    const isDuplicate = reservations.some(res => 
        res.start === start && res.end === end && res.title === title
    );
    if (isDuplicate) {
        openPopup('Hata', 'Bu rezervasyon zaten mevcut!');
        return;
    }

    // Çakışma kontrolü
    if (hasConflict(new Date(start), new Date(end))) {
        openPopup('Hata', 'Bu zaman aralığında çakışma var!');
        return;
    }

    // Rezervasyon ekle
    reservations.push(newRes);
    reservations.sort((a, b) => new Date(a.start) - new Date(b.start));
    console.log('Yeni rezervasyon eklendi:', newRes);

    // LocalStorage'a kaydet
    localStorage.setItem('reservations', JSON.stringify(reservations.filter(r => !r.fromJson)));

    // Arayüzü güncelle
    renderTimeline();
    renderReservationList();
    updateRoomStatus();
    closePopup();

    // Formu temizle
    document.getElementById('start-time').value = '';
    document.getElementById('end-time').value = '';
    document.getElementById('meeting-title').value = '';
}

// Çakışma kontrolü
function hasConflict(newStart, newEnd) {
    return reservations.some(res => {
        const resStart = new Date(res.start);
        const resEnd = new Date(res.end);
        return newStart < resEnd && newEnd > resStart;
    });
}

// Bugünkü rezervasyonları sil
function deleteTodayReservations() {
    const today = new Date().toISOString().slice(0, 10); // Bugünün tarihi (2025-08-20)
    console.log('Silme işlemi için bugünün tarihi:', today);
    console.log('Silme öncesi rezervasyonlar:', reservations);
    if (confirm('Bugünkü tüm rezervasyonları silmek istediğinizden emin misiniz?')) {
        const beforeCount = reservations.length;
        // Sadece bugüne ait rezervasyonları filtrele
        reservations = reservations.filter(res => {
            const resDate = res.start.split('T')[0];
            const shouldKeep = resDate !== today;
            if (!shouldKeep) {
                console.log('Silinen rezervasyon:', res);
            }
            return shouldKeep;
        });
        console.log('Silme sonrası rezervasyonlar:', reservations);
        console.log(`Silinen rezervasyon sayısı: ${beforeCount - reservations.length}`);
        // LocalStorage'ı güncelle
        localStorage.setItem('reservations', JSON.stringify(reservations.filter(r => !r.fromJson)));
        // Arayüzü güncelle
        setTimeout(() => {
            renderTimeline();
            renderReservationList();
            updateRoomStatus();
            if (reservations.length === 0) {
                openPopup('Bilgi', 'Bugünkü rezervasyonlar silindi ve liste boş.');
            } else {
                openPopup('Bilgi', 'Bugünkü rezervasyonlar silindi, kalan rezervasyonlar listelendi.');
            }
        }, 100); // 100ms gecikme ile DOM güncellemesi
    }
}

// Zaman çizelgesini render et
function renderTimeline() {
    const timelineEvents = document.querySelector('.timeline-events');
    timelineEvents.innerHTML = '';

    reservations.forEach(res => {
        const eventBlock = document.createElement('div');
        eventBlock.className = 'event-block';
        const start = new Date(res.start);
        const end = new Date(res.end);
        const startHour = start.getHours() + start.getMinutes() / 60;
        const durationMins = (end - start) / (1000 * 60);
        eventBlock.style.top = `${startHour * 50}px`; // Her saat 50px
        eventBlock.style.height = `${(durationMins / 60) * 50}px`; // Dakikaya göre yükseklik
        eventBlock.textContent = `${start.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - ${end.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}: ${res.title}`;
        timelineEvents.appendChild(eventBlock);
    });
}

// Saatleri timeline'a ekle
function renderTimelineHours() {
    const timelineHours = document.querySelector('.timeline-hours');
    timelineHours.innerHTML = '';
    for (let hour = 0; hour < 24; hour++) {
        const hourDiv = document.createElement('div');
        hourDiv.style.top = `${hour * 50}px`;
        hourDiv.style.height = '50px';
        hourDiv.textContent = `${hour.toString().padStart(2, '0')}:00`;
        timelineHours.appendChild(hourDiv);
    }
}

// Rezervasyon listesini render et
function renderReservationList() {
    const list = document.getElementById('reservation-list');
    list.innerHTML = '';
    reservations.forEach(res => {
        const item = document.createElement('div');
        item.className = 'reservation-item';
        item.textContent = `${res.start.slice(11, 16)} - ${res.end.slice(11, 16)}: ${res.title}`;
        list.appendChild(item);
    });
}

// Oda durumunu güncelle
function updateRoomStatus() {
    const now = new Date();
    const status = document.getElementById('room-status');
    const isBusy = reservations.some(res => {
        const start = new Date(res.start);
        const end = new Date(res.end);
        return now >= start && now < end;
    });
    status.textContent = isBusy ? 'MEŞGUL' : 'MÜSAİT';
    status.classList.toggle('busy', isBusy);
}

// Süre ayarla
function setDuration(mins) {
    const now = new Date();
    const startInput = document.getElementById('start-time');
    const endInput = document.getElementById('end-time');

    // Mevcut zamanı başlangıç olarak set et
    startInput.value = now.toISOString().slice(0, 16);

    if (mins === 'custom') {
        endInput.value = '';
    } else {
        const end = new Date(now.getTime() + mins * 60000);
        endInput.value = end.toISOString().slice(0, 16);
    }
    openPopup(); // Rezervasyon ekleme formunu aç
}

// Saat güncelle
function updateTime() {
    const now = new Date();
    document.getElementById('current-time').textContent = now.toLocaleTimeString();
    document.getElementById('current-time-detail').textContent = now.toLocaleTimeString();
    updateRoomStatus(); // Her saniye durum kontrolü
}

// Now-line konumunu güncelle
function updateNowLine() {
    const now = new Date();
    const currentHour = now.getHours() + now.getMinutes() / 60;
    const nowLine = document.getElementById('now-line');
    nowLine.style.top = `${currentHour * 50}px`;
}

// Popup aç
function openPopup(title, message) {
    const popup = document.getElementById('popup');
    const popupTitle = document.getElementById('popup-title');
    const popupMessage = document.getElementById('popup-message');
    if (title && message) {
        // Footer butonları için mesaj popup'ı
        popupTitle.textContent = title;
        popupMessage.textContent = message;
        document.querySelector('.popup-ok-btn').style.display = 'block';
    } else {
        // Rezervasyon ekleme formu
        popupTitle.textContent = 'Rezervasyon Ekle';
        popupMessage.innerHTML = `
            <input type="datetime-local" id="start-time" aria-label="Başlangıç Zamanı">
            <input type="datetime-local" id="end-time" aria-label="Bitiş Zamanı">
            <input type="text" id="meeting-title" placeholder="Toplantı Başlığı" aria-label="Toplantı Başlığı">
            <button onclick="addReservation()">Kaydet</button>
        `;
        document.querySelector('.popup-ok-btn').style.display = 'none';
    }
    popup.classList.remove('hidden');
}

// Popup kapat
function closePopup() {
    const popup = document.getElementById('popup');
    popup.classList.add('hidden');
    // Rezervasyon ekleme popup'ını temizle
    document.getElementById('start-time').value = '';
    document.getElementById('end-time').value = '';
    document.getElementById('meeting-title').value = '';
}

// Footer fonksiyonları
function showRoomInfo() {
    openPopup('Oda Bilgisi', 'Kapasite: 10 kişi, Projektör ve Wi-Fi mevcut.');
}

function reportIssue() {
    openPopup('Sorun Bildirimi', 'Sorun bildirildi. Teşekkürler!');
}

function findAnotherRoom() {
    openPopup('Oda Arama', 'Başka oda aranıyor... (Şu an desteklenmiyor)');
}

function showCalendar() {
    openPopup('Takvim', 'Takvim gösteriliyor... (Şu an desteklenmiyor)');
}