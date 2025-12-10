const rfid = document.getElementById("rfidInput");
rfid.focus();

let buffer = "";

document.addEventListener("keydown", (e) => {
    // RFID reader types fast, ignore slow/manual keypresses if needed
    if (e.key === "Enter") {
        const tag = buffer;
        buffer = "";

        if (tag.length > 0) {
            console.log("RFID Scanned:", tag);

            // Update display
            document.getElementById("last-uid").textContent = tag;

            // Send to backend
            fetch("/api/attendance", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ uid: tag })
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    console.log("Attendance marked successfully");
                } else {
                    console.error("Error marking attendance:", data.error);
                }
            })
            .catch(error => {
                console.error("Network error:", error);
            });
        }

        return;
    }
    buffer += e.key;
});

// Keep focus on the hidden input
setInterval(() => {
    if (document.activeElement !== rfid) {
        rfid.focus();
    }
}, 1000);
