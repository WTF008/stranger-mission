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
    },
}


def t(lang: str, key: str, **kw) -> str:
    return TEXTS.get(lang, TEXTS["uz"])[key].format(**kw)
