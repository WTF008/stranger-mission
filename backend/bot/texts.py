TEXTS = {
    "uz": {
        "welcome": (
            "<b>STRANGER MISSION</b>ga xush kelibsiz, {name}!\n\n"
            "Bu yerda notanish yoshlar shahar boʻylab jamoaviy missiyalarni birga bajaradi. "
            "Har bir ishtirokchi jumboqning faqat bir qismini oladi — yechim faqat jamoada.\n\n"
            "Boshlash uchun ilovani oching 👇"
        ),
        "open_app": "🚀 Ilovani ochish",
        "menu_button": "Ilova",
        "no_webapp": "Ilova hali sozlanmagan. Birozdan keyin qayta urinib koʻring.",
        "help": (
            "<b>Buyruqlar</b>\n"
            "/start — botni ishga tushirish\n"
            "/app — ilovani ochish\n"
            "/help — yordam"
        ),
        "cmd_start": "Botni ishga tushirish",
        "cmd_app": "Ilovani ochish",
        "cmd_help": "Yordam",
        "myid": "Sizning Telegram ID raqamingiz: <code>{id}</code>",
        "n_team_formed": "🧩 <b>Jamoangiz tuzildi!</b>\nMissiya: <b>{mission}</b>\nJamoada {count} kishi. Ilovani ochib, Team Leader uchun ovoz bering.",
        "n_mission_started": "🚀 <b>{mission}</b> missiyasi boshlandi! Vaqt: {minutes} daqiqa. Clue'ingiz ilovada ochildi.",
        "n_completed": "🏆 Tabriklaymiz! <b>{mission}</b> missiyasi bajarildi. +{xp} XP",
        "n_rejected": "⚠️ <b>{mission}</b>: javob qabul qilinmadi. {comment}",
        "n_expired": "⌛ <b>{mission}</b> missiyasi vaqti tugadi.",
        "n_kicked": "<b>{mission}</b>: missiya boshlanishidan oldin ilovadan chiqib ketdingiz, shuning uchun jamoadan chetlatildingiz. −{xp} XP. Ogohlantirish: {n}/{limit}.",
        "n_blacklisted": "<b>{mission}</b>: ilovadan yana chiqib ketdingiz va jamoadan chetlatildingiz (−{xp} XP). {minutes} daqiqa qora roʻyxatdasiz: bu vaqtda missiyalarga yozila olmaysiz.",
        "n_auto_blocked": "Siz {count} marta qora roʻyxatga tushdingiz, hisobingiz bloklandi. Blokni faqat admin olib tashlay oladi.",
        "n_requeued": "<b>{mission}</b>: jamoada odam yetmay qoldi, jamoa tarqatildi. Siz yana navbatdasiz, oʻrningiz saqlangan.",
        "n_admin_autoblock": "Avtomatik blok: {name} (ID {tg_id}) {count} marta qora roʻyxatga tushdi. Admin panel → Foydalanuvchilar.",
    },
    "ru": {
        "welcome": (
            "Добро пожаловать в <b>STRANGER MISSION</b>, {name}!\n\n"
            "Здесь незнакомые люди вместе проходят командные миссии по городу. "
            "Каждый получает только часть загадки — решить её можно только командой.\n\n"
            "Откройте приложение, чтобы начать 👇"
        ),
        "open_app": "🚀 Открыть приложение",
        "menu_button": "Приложение",
        "no_webapp": "Приложение ещё не настроено. Попробуйте чуть позже.",
        "help": (
            "<b>Команды</b>\n"
            "/start — запустить бота\n"
            "/app — открыть приложение\n"
            "/help — помощь"
        ),
        "cmd_start": "Запустить бота",
        "cmd_app": "Открыть приложение",
        "cmd_help": "Помощь",
        "myid": "Ваш Telegram ID: <code>{id}</code>",
        "n_team_formed": "🧩 <b>Ваша команда собрана!</b>\nМиссия: <b>{mission}</b>\nВ команде {count} чел. Откройте приложение и проголосуйте за Team Leader.",
        "n_mission_started": "🚀 Миссия <b>{mission}</b> началась! Время: {minutes} мин. Ваш clue открыт в приложении.",
        "n_completed": "🏆 Поздравляем! Миссия <b>{mission}</b> выполнена. +{xp} XP",
        "n_rejected": "⚠️ <b>{mission}</b>: ответ не принят. {comment}",
        "n_expired": "⌛ Время миссии <b>{mission}</b> истекло.",
        "n_kicked": "<b>{mission}</b>: вы вышли из приложения до начала миссии и исключены из команды. −{xp} XP. Предупреждение: {n}/{limit}.",
        "n_blacklisted": "<b>{mission}</b>: вы снова вышли из приложения и исключены из команды (−{xp} XP). Вы в чёрном списке на {minutes} мин: записаться на миссии пока нельзя.",
        "n_auto_blocked": "Вы {count} раза попали в чёрный список, аккаунт заблокирован. Снять блокировку может только администратор.",
        "n_requeued": "<b>{mission}</b>: в команде не хватило людей, команда распущена. Вы снова в очереди, ваше место сохранено.",
        "n_admin_autoblock": "Автоблокировка: {name} (ID {tg_id}) {count} раза попал в чёрный список.",
    },
    "en": {
        "welcome": (
            "Welcome to <b>STRANGER MISSION</b>, {name}!\n\n"
            "Strangers team up here to complete missions across the city. "
            "Everyone gets only one piece of the puzzle — it can only be solved together.\n\n"
            "Open the app to get started 👇"
        ),
        "open_app": "🚀 Open the app",
        "menu_button": "App",
        "no_webapp": "The app is not configured yet. Please try again a bit later.",
        "help": (
            "<b>Commands</b>\n"
            "/start — start the bot\n"
            "/app — open the app\n"
            "/help — help"
        ),
        "cmd_start": "Start the bot",
        "cmd_app": "Open the app",
        "cmd_help": "Help",
        "myid": "Your Telegram ID: <code>{id}</code>",
        "n_team_formed": "🧩 <b>Your team is ready!</b>\nMission: <b>{mission}</b>\n{count} people in the team. Open the app and vote for the Team Leader.",
        "n_mission_started": "🚀 Mission <b>{mission}</b> has started! Time: {minutes} min. Your clue is unlocked in the app.",
        "n_completed": "🏆 Congratulations! Mission <b>{mission}</b> is complete. +{xp} XP",
        "n_rejected": "⚠️ <b>{mission}</b>: the answer was not accepted. {comment}",
        "n_expired": "⌛ Time is up for mission <b>{mission}</b>.",
        "n_kicked": "<b>{mission}</b>: you left the app before the mission started and were removed from the team. −{xp} XP. Warning: {n}/{limit}.",
        "n_blacklisted": "<b>{mission}</b>: you left the app again and were removed from the team (−{xp} XP). You are blacklisted for {minutes} minutes and can't join missions until then.",
        "n_auto_blocked": "You were blacklisted {count} times, so your account is blocked. Only an admin can unblock it.",
        "n_requeued": "<b>{mission}</b>: the team ran short of people and was disbanded. You are back in the queue and keep your place.",
        "n_admin_autoblock": "Auto-block: {name} (ID {tg_id}) was blacklisted {count} times.",
    },
}


def t(lang: str, key: str, **kw) -> str:
    return TEXTS.get(lang, TEXTS["uz"])[key].format(**kw)
