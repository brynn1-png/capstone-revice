#include <SoftwareSerial.h>

// SIM800L pins
#define SIM800L_TX 0
#define SIM800L_RX 1

SoftwareSerial sim800l(SIM800L_TX, SIM800L_RX);

void setup() {
  Serial.begin(9600);  // Communication with computer
  sim800l.begin(9600); // Communication with SIM800L

  Serial.println("SIM800L Test Starting...");
  delay(1000);

  // Send AT command to check if SIM800L responds
  Serial.println("Sending AT command...");
  sim800l.println("AT");

  // Wait for response
  delay(2000);

  // Read and print response
  while (sim800l.available()) {
    char c = sim800l.read();
    Serial.print(c);
  }

  Serial.println("\nTest complete. If you see 'OK' or similar, SIM800L is responding.");
}

void loop() {
  // No loop actions needed for this test
}
