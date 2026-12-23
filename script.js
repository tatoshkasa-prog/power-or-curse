// ======================================
// POWER OR CURSE — ONLINE MULTIPLAYER
// ======================================

// 1. SUPABASE SETTINGS

const SUPABASE_URL = "https://mybewbtxallxzcaiigdm.supabase.co";

// Вставь сюда свой Publishable key.
// НЕ вставляй Secret key!
const SUPABASE_KEY = "sb_publishable_16Xx6n19NCuVJ9L514Xnow_IamwbtS0";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    }
);

// ======================================
// 2. HTML ELEMENTS
// ======================================

const powerInput = document.getElementById("powerInput");
const roomInput = document.getElementById("roomInput");
const debuffInput = document.getElementById("debuffInput");

const createBtn = document.getElementById("createBtn");
const joinBtn = document.getElementById("joinBtn");
const debuffBtn = document.getElementById("debuffBtn");
const copyBtn = document.getElementById("copyBtn");

const roomInfo = document.getElementById("roomInfo");
const roomCodeElement = document.getElementById("roomCode");
const waitingText = document.getElementById("waitingText");

const debuffArea = document.getElementById("debuffArea");
const shownPower = document.getElementById("shownPower");

const resultArea = document.getElementById("resultArea");
const resultPower = document.getElementById("resultPower");
const resultDebuff = document.getElementById("resultDebuff");

const message = document.getElementById("message");

// ======================================
// 3. GAME VARIABLES
// ======================================

let currentRoom = null;
let currentRole = null;
let roomChannel = null;

// ======================================
// 4. HELPERS
// ======================================

function showMessage(text, error = false) {
    message.textContent = text;
    message.classList.toggle("error", error);
}

function generateRoomCode() {
    const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";

    for (let i = 0; i < 6; i++) {
        code += characters[
            Math.floor(Math.random() * characters.length)
        ];
    }

    return code;
}

function showCard(power, debuff) {
    resultPower.textContent = power;
    resultDebuff.textContent = debuff;

    resultArea.classList.remove("hidden");
    debuffArea.classList.add("hidden");
    roomInfo.classList.add("hidden");

    showMessage("Карточка успешно создана!");
}

// ======================================
// 5. REALTIME
// ======================================

function listenToRoom(code) {
    if (roomChannel) {
        db.removeChannel(roomChannel);
    }

    roomChannel = db
        .channel("room-" + code)
        .on(
            "postgres_changes",
            {
                event: "UPDATE",
                schema: "public",
                table: "rooms",
                filter: "room_code=eq." + code
            },
            (payload) => {
                const room = payload.new;

                currentRoom = room;

                if (room.status === "completed") {
                    showCard(
                        room.player1_power,
                        room.player2_debuff
                    );
                }
            }
        )
        .subscribe((status) => {
            if (status === "CHANNEL_ERROR") {
                showMessage(
                    "Ошибка синхронизации. Проверь Realtime.",
                    true
                );
            }
        });
}

// ======================================
// 6. CREATE ROOM — PLAYER 1
// ======================================

async function createRoom() {
    const power = powerInput.value.trim();

    if (!power) {
        showMessage("Сначала введи способность!", true);
        return;
    }

    createBtn.disabled = true;
    showMessage("Создаём комнату...");

    try {
        let room = null;

        for (let attempt = 0; attempt < 5; attempt++) {
            const code = generateRoomCode();

            const { data, error } = await db
                .from("rooms")
                .insert({
                    room_code: code,
                    player1_power: power,
                    status: "waiting"
                })
                .select()
                .single();

            if (!error) {
                room = data;
                break;
            }

            if (error.code !== "23505") {
                throw error;
            }
        }

        if (!room) {
            throw new Error(
                "Не удалось создать уникальную комнату."
            );
        }

        currentRoom = room;
        currentRole = "player1";

        roomCodeElement.textContent = room.room_code;

        roomInfo.classList.remove("hidden");
        debuffArea.classList.add("hidden");
        resultArea.classList.add("hidden");

        waitingText.textContent =
            "Ожидаем второго игрока...";

        listenToRoom(room.room_code);

        showMessage(
            "Комната создана! Отправь код другу."
        );

    } catch (error) {
        console.error("CREATE ROOM ERROR:", error);

        showMessage(
            "Ошибка создания: " +
            (error.message || "неизвестная ошибка"),
            true
        );

    } finally {
        createBtn.disabled = false;
    }
}

// ======================================
// 7. JOIN ROOM — PLAYER 2
// ======================================

async function joinRoom() {
    const code = roomInput.value.trim().toUpperCase();

    if (code.length !== 6) {
        showMessage(
            "Введи правильный 6-значный код!",
            true
        );
        return;
    }

    joinBtn.disabled = true;
    showMessage("Ищем комнату...");

    try {
        const { data: room, error } = await db
            .from("rooms")
            .select("*")
            .eq("room_code", code)
            .maybeSingle();

        if (error) throw error;

        if (!room) {
            showMessage("Комната не найдена!", true);
            return;
        }

        if (room.status !== "waiting") {
            showMessage(
                "В этой комнате уже сыграли!",
                true
            );
            return;
        }

        currentRoom = room;
        currentRole = "player2";

        shownPower.textContent = room.player1_power;

        roomInfo.classList.add("hidden");
        resultArea.classList.add("hidden");
        debuffArea.classList.remove("hidden");

        listenToRoom(code);

        showMessage("Ты присоединился к комнате!");

    } catch (error) {
        console.error("JOIN ROOM ERROR:", error);

        showMessage(
            "Ошибка подключения: " +
            (error.message || "неизвестная ошибка"),
            true
        );

    } finally {
        joinBtn.disabled = false;
    }
}

// ======================================
// 8. SUBMIT DEBUFF — PLAYER 2
// ======================================

async function submitDebuff() {
    if (!currentRoom || currentRole !== "player2") {
        showMessage(
            "Сначала присоединись к комнате!",
            true
        );
        return;
    }

    const debuff = debuffInput.value.trim();

    if (!debuff) {
        showMessage("Сначала придумай дебаф!", true);
        return;
    }

    debuffBtn.disabled = true;
    showMessage("Создаём карточку...");

    try {
        const { data, error } = await db
            .from("rooms")
            .update({
                player2_debuff: debuff,
                status: "completed"
            })
            .eq("room_code", currentRoom.room_code)
            .eq("status", "waiting")
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            showMessage(
                "Комната уже завершена другим игроком.",
                true
            );
            return;
        }

        currentRoom = data;

        showCard(
            data.player1_power,
            data.player2_debuff
        );

    } catch (error) {
        console.error("DEBUFF ERROR:", error);

        showMessage(
            "Не удалось сохранить дебаф: " +
            (error.message || "неизвестная ошибка"),
            true
        );

    } finally {
        debuffBtn.disabled = false;
    }
}

// ======================================
// 9. COPY ROOM CODE
// ======================================

copyBtn.addEventListener("click", async () => {
    const code = roomCodeElement.textContent;

    try {
        await navigator.clipboard.writeText(code);
        showMessage("Код комнаты скопирован!");

    } catch (error) {
        console.error(error);
        showMessage(
            "Не удалось скопировать код.",
            true
        );
    }
});

// ======================================
// 10. BUTTON EVENTS
// ======================================

createBtn.addEventListener("click", createRoom);
joinBtn.addEventListener("click", joinRoom);
debuffBtn.addEventListener("click", submitDebuff);

roomInput.addEventListener("input", () => {
    roomInput.value = roomInput.value.toUpperCase();
});

// ======================================
// 11. START
// ======================================

if (
    !SUPABASE_KEY ||
    SUPABASE_KEY === "sb_publishable_16Xx6n19NCuVJ9L514Xnow_IamwbtS0"
) {
    showMessage("Вставь Publishable key в script.js.");
} else {
    showMessage("Supabase подключён. Можно играть!");
}
