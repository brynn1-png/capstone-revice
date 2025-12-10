#include <SoftwareSerial.h>

// SIM800L pins
#define SIM800L_TX 10
#define SIM800L_RX 11

SoftwareSerial sim800l(SIM800L_TX, SIM800L_RX);

void setup() {
  Serial.begin(9600);  // Communication with computer
  sim800l.begin(9600); // Communication with SIM800L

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

  Serial.println("Arduino SMS Gateway Ready");
  Serial.println("Type 'AT' in Serial Monitor to test SIM800L manually");
  Serial.println("If no 'SIM800L: OK' response, SIM800L is not working");
}

void loop() {
  // Check for commands from computer
  if (Serial.available()) {
    String command = Serial.readStringUntil('\n');
    command.trim();

    if (command.startsWith("SMS:")) {
      // Parse SMS command: SMS:PHONE_NUMBER:MESSAGE
      int firstColon = command.indexOf(':');
      int secondColon = command.indexOf(':', firstColon + 1);

      if (firstColon != -1 && secondColon != -1) {
        String phoneNumber = command.substring(firstColon + 1, secondColon);
        String message = command.substring(secondColon + 1);

        sendSMS(phoneNumber, message);
      }
    } else if (command.length() > 0) {
      // Pass through AT commands to SIM800L for debugging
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

  // Clear any previous responses
  while (sim800l.available()) {
    sim800l.read();
  }

  // Set recipient phone number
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
  delay(100);

  // Send Ctrl+Z to end message
  sim800l.write(26);

  Serial.println("Waiting for SIM800L response...");

  // Wait for response from SIM800L
  unsigned long startTime = millis();
  bool success = false;
  bool error = false;
  String response = "";

  while (millis() - startTime < 15000) { // Wait up to 15 seconds
    if (sim800l.available()) {
      char c = sim800l.read();
      response += c;
      Serial.print(c); // Echo to serial monitor

      // Check for success indicators - SIM800L typically responds with +CMGS: <mr> followed by OK
      if (response.indexOf("+CMGS:") != -1) {
        success = true;
        Serial.println("\nDetected +CMGS: success");
        break;
      }

      // Check for OK after CMGS (some SIM800L modules send OK after CMGS)
      if (response.indexOf("OK") != -1 && response.indexOf("+CMGS:") != -1) {
        success = true;
        Serial.println("\nDetected OK after CMGS");
        break;
      }

      // Check for error indicators
      if (response.indexOf("ERROR") != -1 || response.indexOf("+CMS ERROR") != -1) {
        error = true;
        Serial.println("\nDetected ERROR");
        break;
      }
    }
  }

  Serial.println("\nFull response received:");
  Serial.println(response);

  // Send status back to computer
  if (success) {
    Serial.println("SMS_SUCCESS");
  } else if (error) {
    Serial.println("SMS_FAILED");
  } else {
    // Timeout or no clear response
    Serial.println("SMS_TIMEOUT");
  }
}
