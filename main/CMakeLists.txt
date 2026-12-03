# When adding files, remember to add them to the idf_component_register() function below, otherwise they will not be compiled into the project. 
# Only adding cpp files, the web related files are stored in firmware image and are not compiled into the project. 
set(MQTT_CONNECTIVITY_EMBEDDED_CERTS)
if(CONFIG_CONNECTIVITY_MQTT_USE_CUSTOM_CA)
     set(MQTT_CONNECTIVITY_CA_FILE "${CMAKE_CURRENT_LIST_DIR}/mqtt_connectivity/broker_ca.pem")
     if(NOT EXISTS "${MQTT_CONNECTIVITY_CA_FILE}")
          message(FATAL_ERROR "Custom MQTT CA is enabled, but mqtt_connectivity/broker_ca.pem is missing")
     endif()
     list(APPEND MQTT_CONNECTIVITY_EMBEDDED_CERTS "mqtt_connectivity/broker_ca.pem")
endif()

idf_component_register(
     SRCS
          "Fault_tolerant_iot_proj.cpp"
          "event_notifier/event_notifier.cpp"
          "hardware_controller/hardware_controller.cpp"
          "hardware_controller/lcd_i2c.cpp"
          "local_controller/local_controller.cpp"
          "mqtt_connectivity/mqtt_connectivity.cpp"
          "web_hoster/web_hoster.cpp"

     PRIV_REQUIRES 
          "driver"
          "esp_driver_gpio"
          "esp_driver_ledc"
          "esp_driver_i2c"
          "esp_adc"
          "esp_timer"
          "esp_wifi"
          "esp_netif"
          "esp_event"
          "nvs_flash"
          "esp_http_server"
          "esp-tls"
          "log"
          "cjson"
          "mdns"
          "mqtt"
          "esp_driver_gpio"
          "esp_driver_ledc"

     EMBED_TXTFILES
          "web_hoster/web/index.html"
          "web_hoster/web/style.css"
          "web_hoster/web/app.js"
          ${MQTT_CONNECTIVITY_EMBEDDED_CERTS}

     INCLUDE_DIRS
          "."
          "event_notifier"
          "hardware_controller"
          "local_controller"
          "mqtt_connectivity"
          "web_hoster"
)