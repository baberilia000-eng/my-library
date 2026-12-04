/* ============================================================
   LIBHUB — страница книги. Полная замена book.css.
   Имена классов не менялись — HTML/JS трогать не нужно.
   ============================================================ */

/* --- Ссылка «назад» --- */
.bp-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 24px 0 10px;
  color: var(--muted);
  text-decoration: none;
  font-size: 14px;
  font-weight: 600;
  padding: 8px 16px 8px 12px;
  border-radius: 12px;
  border: 1px solid transparent;
  transition: color .2s, background .2s, border-color .2s, transform .2s;
}
.bp-back::before {
  content: "←";
  font-weight: 800;
  font-size: 15px;
}
.bp-back:hover {
  color: var(--accent-light);
  background: rgba(59, 130, 246, .08);
  border-color: rgba(59, 130, 246, .3);
  transform: translateX(-4px);
}

/* --- Главная панель книги (герой-карточка) --- */
.bp-layout {
  position: relative;
  display: flex;
  gap: 26px;
  margin-top: 14px;
  padding: 28px;
  border-radius: 24px;
  border: 1px solid var(--border);
  background:
    radial-gradient(130% 150% at 100% 0%, rgba(59, 130, 246, .12), transparent 55%),
    radial-gradient(90% 120% at 0% 100%, rgba(96, 165, 250, .05), transparent 60%),
    linear-gradient(160deg, var(--surface) 0%, #10141d 100%);
  box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
  overflow: hidden;
  animation: bpRise .55s ease both;
}
/* тонкая светлая кромка сверху — эффект «подсвеченной грани» */
.bp-layout::before {
  content: "";
  position: absolute;
  top: 0; left: 8%; right: 8%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(96, 165, 250, .55), transparent);
}

/* --- Обложка со свечением --- */
.bp-cover {
  flex-shrink: 0;
  width: 150px;
  aspect-ratio: 2 / 3;
  border-radius: 14px;
  overflow: hidden;
  background: radial-gradient(circle at 30% 18%, #243352, #0d1526 78%);
  border: 1px solid rgba(96, 165, 250, .28);
  box-shadow:
    0 16px 38px rgba(0, 0, 0, .55),
    0 0 30px rgba(59, 130, 246, .18);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 14px;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: .4px;
  line-height: 1.4;
  color: #dbe4f3;
  transition: transform .35s ease, box-shadow .35s ease;
}
.bp-cover:hover {
  transform: translateY(-5px) scale(1.02);
  box-shadow:
    0 22px 46px rgba(0, 0, 0, .6),
    0 0 44px rgba(59, 130, 246, .32);
}
.bp-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* --- Информация справа --- */
.bp-info {
  min-width: 0;
}

.bp-title {
  font-size: 30px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -.5px;
  margin-bottom: 6px;
  background: linear-gradient(95deg, #f8fafc 40%, #93c5fd 95%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: bpRise .55s ease .08s both;
}

.bp-author {
  color: var(--muted);
  font-size: 15px;
  margin-bottom: 16px;
  animation: bpRise .55s ease .14s both;
}

/* --- Бейдж жанра с градиентом --- */
.bp-genre {
  display: inline-block;
  font-size: 11px;
  letter-spacing: 1px;
  text-transform: uppercase;
  font-weight: 800;
  color: #dbeafe;
  background: linear-gradient(120deg, #2563eb, #3b82f6);
  padding: 7px 16px;
  border-radius: 50px;
  box-shadow: 0 4px 16px rgba(59, 130, 246, .35);
  margin-bottom: 14px;
  animation: bpRise .55s ease .2s both;
}

/* --- Чипы поджанров --- */
.bp-subs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 18px;
  animation: bpRise .55s ease .26s both;
}
.bp-subs span {
  font-size: 12px;
  font-weight: 600;
  color: #b6c2d6;
  background: rgba(255, 255, 255, .05);
  border: 1px solid rgba(255, 255, 255, .1);
  padding: 6px 12px;
  border-radius: 50px;
  transition: background .2s, border-color .2s, color .2s, transform .2s;
  cursor: default;
}
.bp-subs span:hover {
  background: rgba(59, 130, 246, .15);
  border-color: rgba(96, 165, 250, .45);
  color: #dbeafe;
  transform: translateY(-2px);
}

/* --- Описание в аккуратной панели --- */
.bp-desc {
  font-size: 14.5px;
  line-height: 1.65;
  color: var(--muted);
  white-space: pre-line;
  margin-bottom: 22px;
  padding: 14px 18px;
  border-radius: 14px;
  background: rgba(255, 255, 255, .03);
  border-left: 3px solid var(--accent);
  animation: bpRise .55s ease .32s both;
}

/* --- Кнопка «Читать онлайн» с бегущим бликом --- */
.bp-read-btn {
  position: relative;
  display: inline-block;
  overflow: hidden;
  background: linear-gradient(120deg, #2563eb, #3b82f6 55%, #60a5fa);
  background-size: 200% 100%;
  color: #fff;
  text-decoration: none;
  text-align: center;
  font-weight: 800;
  font-size: 15px;
  letter-spacing: .3px;
  padding: 15px 34px;
  border-radius: 14px;
  box-shadow:
    0 8px 24px rgba(59, 130, 246, .35),
    inset 0 1px 0 rgba(255, 255, 255, .25);
  transition: transform .2s ease, box-shadow .25s ease, background-position .4s ease;
  animation: bpRise .55s ease .38s both;
}
.bp-read-btn::after {
  content: "";
  position: absolute;
  top: 0; left: -80%;
  width: 50%;
  height: 100%;
  background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .35), transparent);
  transform: skewX(-18deg);
  transition: left .55s ease;
}
.bp-read-btn:hover {
  transform: translateY(-2px);
  background-position: 100% 0;
  box-shadow:
    0 12px 32px rgba(59, 130, 246, .5),
    inset 0 1px 0 rgba(255, 255, 255, .3);
}
.bp-read-btn:hover::after {
  left: 130%;
}
.bp-read-btn:active {
  transform: translateY(0) scale(.98);
}

/* --- Пустое состояние --- */
.bp-empty {
  color: var(--muted);
  padding: 40px 0;
  text-align: center;
  font-size: 15px;
  animation: bpRise .5s ease both;
}

/* --- Появление блоков --- */
@keyframes bpRise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* --- Мобильная версия --- */
@media (max-width: 480px) {
  .bp-layout {
    flex-direction: column;
    align-items: center;
    gap: 18px;
    padding: 22px 18px;
    text-align: center;
  }
  .bp-cover {
    width: 150px;
  }
  .bp-title {
    font-size: 24px;
  }
  .bp-desc {
    text-align: left;
  }
  .bp-read-btn {
    width: 100%;
  }
}
