#include "lcd_i2c.h"

#include <cstdio>
#include <cstring>

#include "driver/i2c_master.h"
#include "esp_log.h"
#include "esp_rom_sys.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace
{
    constexpr char TAG[] = "lcd_i2c";
    constexpr uint8_t LCD_BACKLIGHT = 0x08;
    constexpr uint8_t LCD_ENABLE = 0x04;
    constexpr uint8_t LCD_RS_DATA = 0x01;
    constexpr uint8_t CANDIDATE_ADDRS[] = {0x27, 0x3F};

    i2c_master_bus_handle_t i2c_bus = nullptr;
    i2c_master_dev_handle_t lcd_dev = nullptr;
    uint8_t lcd_addr = 0;
    bool ready = false;
    char prev_line0[17] = {};
    char prev_line1[17] = {};

    bool write_expander(uint8_t data)
    {
        if (lcd_dev == nullptr)
        {
            return false;
        }
        return i2c_master_transmit(lcd_dev, &data, 1, 50) == ESP_OK;
    }

    bool pulse_enable(uint8_t data)
    {
        if (!write_expander(static_cast<uint8_t>(data | LCD_ENABLE)))
        {
            return false;
        }
        esp_rom_delay_us(2);
        if (!write_expander(static_cast<uint8_t>(data & ~LCD_ENABLE)))
        {
            return false;
        }
        esp_rom_delay_us(50);
        return true;
    }

    bool write_nibble(uint8_t nibble_high, uint8_t mode)
    {
        const uint8_t data = static_cast<uint8_t>((nibble_high & 0xF0U) | mode | LCD_BACKLIGHT);
        return pulse_enable(data);
    }

    bool send_byte(uint8_t value, uint8_t mode)
    {
        if (!write_nibble(static_cast<uint8_t>(value & 0xF0U), mode))
        {
            return false;
        }
        return write_nibble(static_cast<uint8_t>((value << 4) & 0xF0U), mode);
    }

    bool send_command(uint8_t cmd)
    {
        return send_byte(cmd, 0);
    }

    bool send_char(char ch)
    {
        return send_byte(static_cast<uint8_t>(ch), LCD_RS_DATA);
    }

    void pad_line_16(const char *src, char out[17])
    {
        std::size_t i = 0;
        if (src != nullptr)
        {
            while (i < 16 && src[i] != '\0')
            {
                const unsigned char c = static_cast<unsigned char>(src[i]);
                out[i] = (c >= 32 && c <= 126) ? static_cast<char>(c) : ' ';
                ++i;
            }
        }
        while (i < 16)
        {
            out[i++] = ' ';
        }
        out[16] = '\0';
    }

    bool write_row(uint8_t ddram_addr, const char line[17])
    {
        if (!send_command(static_cast<uint8_t>(0x80U | ddram_addr)))
        {
            return false;
        }
        for (int i = 0; i < 16; ++i)
        {
            if (!send_char(line[i]))
            {
                return false;
            }
        }
        return true;
    }
}

namespace lcd_i2c
{
    bool init(int sda_gpio, int scl_gpio)
    {
        if (ready)
        {
            return true;
        }
        if (sda_gpio < 0 || scl_gpio < 0)
        {
            ESP_LOGI(TAG, "LCD 1602 I2C disabled (SDA/SCL unassigned)");
            return false;
        }

        i2c_master_bus_config_t bus_cfg = {};
        bus_cfg.i2c_port = I2C_NUM_0;
        bus_cfg.sda_io_num = static_cast<gpio_num_t>(sda_gpio);
        bus_cfg.scl_io_num = static_cast<gpio_num_t>(scl_gpio);
        bus_cfg.clk_source = I2C_CLK_SRC_DEFAULT;
        bus_cfg.glitch_ignore_cnt = 7;
        bus_cfg.flags.enable_internal_pullup = true;

        if (i2c_new_master_bus(&bus_cfg, &i2c_bus) != ESP_OK)
        {
            ESP_LOGW(TAG, "Failed to initialize I2C master bus on SDA=%d SCL=%d", sda_gpio, scl_gpio);
            i2c_bus = nullptr;
            return false;
        }

        uint8_t found_addr = 0;
        for (uint8_t addr : CANDIDATE_ADDRS)
        {
            if (i2c_master_probe(i2c_bus, addr, 100) == ESP_OK)
            {
                found_addr = addr;
                break;
            }
        }

        if (found_addr == 0)
        {
            ESP_LOGW(TAG, "LCD 1602 I2C not detected at 0x27/0x3F (SDA=%d, SCL=%d); continuing without LCD",
                     sda_gpio, scl_gpio);
            return false;
        }

        i2c_device_config_t dev_cfg = {};
        dev_cfg.dev_addr_length = I2C_ADDR_BIT_LEN_7;
        dev_cfg.device_address = found_addr;
        dev_cfg.scl_speed_hz = 100000;

        if (i2c_master_bus_add_device(i2c_bus, &dev_cfg, &lcd_dev) != ESP_OK)
        {
            ESP_LOGW(TAG, "Failed to register LCD I2C device at 0x%02X", found_addr);
            lcd_dev = nullptr;
            return false;
        }

        lcd_addr = found_addr;

        // HD44780 4-bit initialization sequence over PCF8574
        vTaskDelay(pdMS_TO_TICKS(50));
        write_expander(LCD_BACKLIGHT);
        vTaskDelay(pdMS_TO_TICKS(10));

        write_nibble(0x30, 0);
        vTaskDelay(pdMS_TO_TICKS(5));
        write_nibble(0x30, 0);
        esp_rom_delay_us(200);
        write_nibble(0x30, 0);
        esp_rom_delay_us(200);
        write_nibble(0x20, 0); // Switch to 4-bit mode
        esp_rom_delay_us(200);

        send_command(0x28); // Function set: 4-bit, 2 lines, 5x8 font
        send_command(0x0C); // Display ON, cursor OFF, blink OFF
        send_command(0x06); // Entry mode: increment, no shift
        send_command(0x01); // Clear display
        vTaskDelay(pdMS_TO_TICKS(3));

        ready = true;
        prev_line0[0] = '\0';
        prev_line1[0] = '\0';
        update_lines("SafeHaven IoT", "Initializing...");

        ESP_LOGI(TAG, "LCD 1602 I2C initialized at 0x%02X (SDA=%d, SCL=%d)",
                 lcd_addr, sda_gpio, scl_gpio);
        return true;
    }

    bool is_ready()
    {
        return ready;
    }

    uint8_t detected_address()
    {
        return lcd_addr;
    }

    bool update_lines(const char *line0, const char *line1)
    {
        if (!ready || lcd_dev == nullptr)
        {
            return false;
        }

        char buf0[17] = {};
        char buf1[17] = {};
        pad_line_16(line0, buf0);
        pad_line_16(line1, buf1);

        bool ok = true;
        if (std::strcmp(buf0, prev_line0) != 0)
        {
            if (write_row(0x00, buf0))
            {
                std::memcpy(prev_line0, buf0, sizeof(prev_line0));
            }
            else
            {
                ok = false;
            }
        }
        if (std::strcmp(buf1, prev_line1) != 0)
        {
            if (write_row(0x40, buf1))
            {
                std::memcpy(prev_line1, buf1, sizeof(prev_line1));
            }
            else
            {
                ok = false;
            }
        }
        return ok;
    }
}
