#include <SoftwareSerial.h>

// SIM800L pins
#define SIM800L_TX 10
#define SIM800L_RX 11

// LED pin for status indication
#define LED_PIN 13

SoftwareSerial sim800l(SIM800L_TX, SIM800L_RX);

void setup() {
  Serial.begin(9600);  // Communication with computer
  sim800l.begin(9600); // Communication with SIM800L

  // Initialize LED pin
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW); // Start with LED off

  delay(1000);

  Serial.println("Arduino starting...");

  // Test SIM800L communication
  Serial.println("Testing SIM800L communication...");
  sim800l.println("AT");
  delay(2000); // Wait longer for response

  // Check if SIM800L is responding
  Serial.println("Checking SIM800L response...");
  sim800l.println("AT");
  delay(2000);

  // Set SMS text mode
  Serial.println("Setting SMS text mode...");
  sim800l.println("AT+CMGF=1");
  delay(2000);

  // Check network registration
  Serial.println("Checking network registration...");
  sim800l.println("AT+CREG?");
  delay(2000);

  // Check signal quality
  Serial.println("Checking signal quality...");
  sim800l.println("AT+CSQ");
  delay(2000);

  Serial.println("Arduino SMS Gateway Ready - Check SIM800L responses above");
}

void loop() {
  // Check for commands from computer
  if (Serial.available()) {
    String command = Serial.readStringUntil('\n');
    command.trim();

    // Debug: print received command
    Serial.print("Received command: '");
    Serial.print(command);
    Serial.println("'");

    if (command == "PING") {
      // Respond to ping command
      Serial.println("PONG");
    } else if (command.startsWith("SMS:")) {
      // Parse SMS command: SMS:PHONE_NUMBER:MESSAGE
      int firstColon = command.indexOf(':');
      int secondColon = command.indexOf(':', firstColon + 1);

      if (firstColon != -1 && secondColon != -1) {
        String phoneNumber = command.substring(firstColon + 1, secondColon);
        String message = command.substring(secondColon + 1);

        sendSMS(phoneNumber, message);
      }
    } else if (command.length() > 0 && !command.startsWith("AT") && command != "PING") {
      // Pass through non-AT commands to SIM800L for debugging (but not PING which we handled above)
      Serial.print("Sending to SIM800L: ");
      Serial.println(command);
      sim800l.println(command);
      delay(100); // Small delay for command processing
    }
  }

  // Forward SIM800L responses to computer
  if (sim800l.available()) {
    String response = sim800l.readString();
    Serial.print("SIM800L: ");
    Serial.println(response);
  }
}

void sendSMS(String phoneNumber, String message) {
  Serial.print("Sending SMS to: ");
  Serial.println(phoneNumber);

  // Turn on LED to indicate SMS sending activity
  digitalWrite(LED_PIN, HIGH);

  // Clear any previous responses
  while (sim800l.available()) {
    sim800l.read();
  }

  // First check if SIM800L is responsive
  Serial.println("Checking SIM800L responsiveness...");
  sim800l.println("AT");
  delay(1000);

  bool simResponsive = false;
  unsigned long checkStart = millis();
  while (millis() - checkStart < 2000) {
    if (sim800l.available()) {
      String response = sim800l.readString();
      Serial.print("SIM800L AT response: ");
      Serial.println(response);
      if (response.indexOf("OK") != -1) {
        simResponsive = true;
        break;
      }
    }
  }

  if (!simResponsive) {
    Serial.println("ERROR: SIM800L not responding to AT command");
    Serial.println("SMS_FAILED");
    return;
  }

  // Check network registration
  Serial.println("Checking network registration...");
  sim800l.println("AT+CREG?");
  delay(1000);

  bool networkRegistered = false;
  checkStart = millis();
  while (millis() - checkStart < 2000) {
    if (sim800l.available()) {
      String response = sim800l.readString();
      Serial.print("Network registration: ");
      Serial.println(response);
      if (response.indexOf("+CREG: 0,1") != -1 || response.indexOf("+CREG: 0,5") != -1) {
        networkRegistered = true;
        break;
      }
    }
  }

  if (!networkRegistered) {
    Serial.println("ERROR: Not registered on network");
    Serial.println("SMS_FAILED");
    return;
  }

  // Set recipient phone number
  Serial.println("Setting recipient phone number...");
  sim800l.print("AT+CMGS=\"");
  sim800l.print(phoneNumber);
  sim800l.println("\"");

  // Wait for '>' prompt from SIM800L
  unsigned long promptStart = millis();
  bool promptReceived = false;
  while (millis() - promptStart < 5000) { // Wait up to 5 seconds for prompt
    if (sim800l.available()) {
      char c = sim800l.read();
      Serial.print(c);
      if (c == '>') {
        promptReceived = true;
        break;
      }
    }
  }

  if (!promptReceived) {
    Serial.println("ERROR: No prompt received from SIM800L");
    Serial.println("SMS_FAILED");
    return;
  }

  // Send message
  sim800l.print(message);

  // Wait a bit before sending Ctrl+Z
  delay(200);

  // Send Ctrl+Z to end message (ASCII 26)
  sim800l.write(26);

  // Give SIM800L time to process the message
  delay(500);

  Serial.println("Waiting for SIM800L response...");

  // Wait for response from SIM800L
  unsigned long startTime = millis();
  bool success = false;
  bool error = false;
  String fullResponse = "";

  while (millis() - startTime < 25000) { // Wait up to 25 seconds for full response
    if (sim800l.available()) {
      String chunk = sim800l.readString();
      fullResponse += chunk;
      Serial.print(chunk); // Echo to serial monitor

      // Check for success indicators - SIM800L can respond in different ways
      if ((fullResponse.indexOf("+CMGS:") != -1 && fullResponse.indexOf("OK") != -1) ||
          (fullResponse.indexOf("+CMGS:") != -1 && fullResponse.indexOf("\r\nOK") != -1) ||
          (fullResponse.indexOf("+CMGS:") != -1 && fullResponse.indexOf("\nOK") != -1)) {
        success = true;
        Serial.println("\n✅ SMS sent successfully (+CMGS + OK detected)");
        break;
      }

      // Some SIM800L modules just send +CMGS: <mr> without OK
      if (fullResponse.indexOf("+CMGS:") != -1 && fullResponse.length() > 10) {
        // Wait a bit more to see if OK comes
        delay(500);
        if (sim800l.available()) {
          String extra = sim800l.readString();
          fullResponse += extra;
          Serial.print(extra);
          if (fullResponse.indexOf("OK") != -1) {
            success = true;
            Serial.println("\n✅ SMS sent successfully (+CMGS + delayed OK)");
            break;
          }
        } else {
          // If no OK but we got +CMGS, consider it success for some modules
          success = true;
          Serial.println("\n✅ SMS sent successfully (+CMGS detected, no OK needed)");
          break;
        }
      }

      // Check for error indicators
      if (fullResponse.indexOf("ERROR") != -1 ||
          fullResponse.indexOf("+CMS ERROR") != -1 ||
          fullResponse.indexOf("+CME ERROR") != -1 ||
          fullResponse.indexOf("FAIL") != -1) {
        error = true;
        Serial.println("\n❌ SMS failed (ERROR detected)");
        break;
      }
    }

    // Small delay to prevent busy waiting
    delay(10);
  }

  Serial.println("\n📄 Full SIM800L response:");
  Serial.println(fullResponse);

  // Send status back to computer
  if (success) {
    Serial.println("SMS_SUCCESS");
  } else if (error) {
    Serial.println("SMS_FAILED");
  } else {
    // Timeout or no clear response
    Serial.println("SMS_TIMEOUT");
  }

  // Turn off LED after SMS operation completes
  digitalWrite(LED_PIN, LOW);
}
