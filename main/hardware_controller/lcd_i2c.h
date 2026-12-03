#ifndef LCD_I2C_H
#define LCD_I2C_H

#include <cstdint>

namespace lcd_i2c
{
    bool init(int sda_gpio, int scl_gpio);
    bool is_ready();
    uint8_t detected_address();
    bool update_lines(const char *line0, const char *line1);
}

#endif
