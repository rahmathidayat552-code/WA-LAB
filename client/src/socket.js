import { io } from "socket.io-client";

// Otomatis nyambung ke host yang lagi diakses (localhost ATAU IP lab),
// jadi tidak perlu ubah kode saat dipakai di komputer lain.
const socket = io(window.location.origin, {
  autoConnect: false,
});

export default socket;
