# World Cup Simulator API

Aplikasi ini adalah simulator turnamen sepak bola (format Piala Dunia).

## Persiapan
1. Pastikan Node.js dan npm terinstal.
2. `npm install`
3. Salin `.env.example` ke `.env` dan atur variabel lingkungan.
4. `npx prisma migrate dev --name init`
5. Jalankan server: `node index.js`

## API Endpoints

### Auth
- `POST /login`: Login admin, mengembalikan JWT.

### Tim
- `GET /teams`: Mendapatkan semua tim.
- `POST /teams`: Menambahkan tim baru (Admin).

### Grup & Klasemen
- `GET /groups`: Mendapatkan semua grup dan timnya.
- `GET /groups/:id/standings`: Klasemen satu grup.
- `GET /standings`: Klasemen semua grup.

### Pertandingan
- `GET /matches`: Mendapatkan semua pertandingan (dapat difilter).
- `PUT /matches/:id/result`: Input hasil pertandingan (Admin).

### Turnamen
- `POST /tournament/setup`: Inisialisasi jadwal fase grup.
- `POST /tournament/advance`: Generate bracket knockout.
- `GET /bracket`: Lihat bracket fase knockout.

### Bonus
- `DELETE /tournament/reset`: Reset hasil turnamen.
- `GET /teams/:id/stats`: Statistik agregat tim.
