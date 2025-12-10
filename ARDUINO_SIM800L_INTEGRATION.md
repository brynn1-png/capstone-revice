# Arduino SIM800L SMS Integration Guide

This guide explains how to integrate SMS sending capabilities into the RFID Attendance System using Arduino Uno R3 and SIM800L GSM module.

## Overview

The SMS integration allows the system to send SMS notifications for attendance events, alerts, and other system notifications. The integration consists of:

- **Arduino Uno R3** with SIM800L GSM module for SMS sending
- **Node.js SMS Server** providing HTTP API endpoints
- **Web Interface** for testing and configuration

## Hardware Requirements

### Arduino Uno R3
- Microcontroller board for controlling the SIM800L module
- USB connection to computer for power and communication

### SIM800L GSM Module
- GSM/GPRS module for cellular communication
- Supports SMS, voice calls, and data transmission
- Requires SIM card with SMS capability and sufficient balance

### Additional Components
- SIM card (with SMS plan)
- Power supply (SIM800L requires stable 3.7-4.2V, 2A peak)
- Antennas (GSM antenna for better signal)
- Connecting wires/jumpers

## Hardware Connections

### SIM800L to Arduino Uno R3 Pinout

| SIM800L Pin | Arduino Uno Pin | Description |
|-------------|-----------------|-------------|
| VCC | 5V | Power supply (use external power for SIM800L) |
| GND | GND | Ground connection |
| TXD | 10 (RX) | Serial communication - SIM800L TX to Arduino RX |
| RXD | 11 (TX) | Serial communication - SIM800L RX to Arduino TX |
| PWRKEY | 9 | Power on/off control (optional) |

### Important Notes
- **Power Supply**: SIM800L requires a stable power supply. Arduino's 5V pin may not be sufficient for transmission. Consider using a dedicated power supply.
- **Antenna**: Connect GSM antenna to SIM800L for better signal strength.
- **SIM Card**: Insert SIM card into SIM800L slot before powering on.

## Software Setup

### 1. Arduino Firmware

Upload the `arduino_sms_gateway.ino` sketch to your Arduino Uno R3:

1. Open Arduino IDE
2. Load `arduino_sms_gateway.ino`
3. Select "Arduino Uno" as board
4. Select correct COM port
5. Click "Upload"

### 2. Node.js Dependencies

Install required Node.js packages:

```bash
npm install
```

The following packages are required for SMS functionality:
- `serialport`: For serial communication with Arduino
- `@serialport/parser-readline`: For parsing serial data

### 3. Configuration

#### Serial Port Configuration
The SMS server automatically detects Arduino ports, but you can modify detection logic in `sms-server.js` if needed.

#### SMS Server Port
Default port: 3002
Can be changed in `sms-server.js` constructor.

## Usage

### Starting the SMS Service

```bash
# Start SMS server
npm run start-sms

# Or run directly
node src/js/sms-server.js

# Or for development with auto-restart
npm run dev-sms
```

### API Endpoints

#### Connect to SMS Service
```
POST /api/sms/connect
```
Connects to Arduino/SIM800L device.

#### Send SMS
```
POST /api/sms/send
Content-Type: application/json

{
  "phoneNumber": "+639xxxxxxxxx",
  "message": "Your SMS message here"
}
```

#### Check Connection Status
```
GET /api/sms/status
```

#### Test Connection
```
GET /api/sms/test-connection
```

### Testing Interface

Access the testing interface at:
```
http://localhost:3002/src/html/arduino-test.html
```

This interface allows you to:
- Check port availability
- Connect/disconnect from Arduino
- Send test SMS messages
- Monitor communication logs

## Integration with Attendance System

### Automatic SMS Notifications

To integrate SMS notifications into the attendance system:

1. **Import SMS Service** in your main application:
```javascript
import SMSServer from './sms-server.js';
```

2. **Send SMS on Attendance Events**:
```javascript
// Example: Send SMS when student checks in
const smsServer = new SMSServer();
await smsServer.sendSMS('+639123456789', 'Student John Doe checked in at 8:00 AM');
```

3. **Configure Notification Rules**:
- Late arrival notifications
- Absent student alerts
- Parent notifications
- Admin alerts

### Database Integration

Store SMS logs and notification preferences in the database:

```sql
-- SMS logs table
CREATE TABLE sms_logs (
    id SERIAL PRIMARY KEY,
    phone_number VARCHAR(20),
    message TEXT,
    status VARCHAR(20),
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notification preferences
CREATE TABLE notification_settings (
    id SERIAL PRIMARY KEY,
    user_id INT,
    sms_enabled BOOLEAN DEFAULT true,
    phone_number VARCHAR(20)
);
```

## Troubleshooting

### Common Issues

#### 1. Arduino Not Detected
- Check USB connection
- Verify COM port in Device Manager (Windows) or `ls /dev/tty*` (Linux/Mac)
- Try different USB ports
- Restart Arduino IDE and computer

#### 2. SIM800L Not Responding
- Check power supply (SIM800L needs stable power)
- Verify SIM card insertion and PIN status
- Check signal strength with `AT+CSQ` command
- Ensure correct baud rate (9600)

#### 3. SMS Sending Fails
- Check SIM card balance
- Verify phone number format (+639xxxxxxxxx)
- Check network registration with `AT+CREG?`
- Ensure antenna is connected

#### 4. Serial Communication Issues
- Verify TX/RX pin connections
- Check for voltage level compatibility
- Try different baud rates
- Use serial monitor to debug

### Debug Commands

Send these commands via Arduino Serial Monitor for debugging:

- `AT` - Test basic communication
- `AT+CREG?` - Check network registration
- `AT+CSQ` - Check signal quality
- `AT+CMGF=1` - Set SMS text mode

### Logs and Monitoring

- Check Node.js console for SMS server logs
- Use Arduino Serial Monitor for firmware debugging
- Monitor `/api/sms/status` endpoint for connection status

## Security Considerations

- Store phone numbers securely
- Implement rate limiting for SMS sending
- Validate phone number formats
- Consider SMS delivery confirmations
- Protect API endpoints with authentication

## Performance Notes

- SMS sending can take 10-30 seconds per message
- Implement queuing for multiple SMS requests
- Consider cellular network congestion during peak hours
- Monitor SIM card balance and network coverage

## Next Steps

1. Test the integration with the provided testing interface
2. Integrate SMS notifications into attendance workflows
3. Set up monitoring and alerting for SMS service health
4. Configure notification preferences and rules
5. Test with real attendance scenarios

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review Arduino Serial Monitor output
3. Check Node.js server logs
4. Verify hardware connections and power supply
