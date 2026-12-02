package org.biodiful.config;

import java.time.LocalTime;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;
import tools.jackson.databind.module.SimpleModule;
import tools.jackson.datatype.hibernate7.Hibernate7Module;
import tools.jackson.datatype.hibernate7.Hibernate7Module.Feature;

@Configuration
public class JacksonConfiguration {

    /**
     * Support for Java date and time API is built into Jackson 3: only customize {@link LocalTime} serialization.
     * @return the corresponding Jackson module.
     */
    @Bean
    public SimpleModule javaTimeModule() {
        final SimpleModule javaTime = new SimpleModule("biodiful-java-time");
        javaTime.addSerializer(
            LocalTime.class,
            new ValueSerializer<LocalTime>() {
                @Override
                public void serialize(LocalTime value, JsonGenerator gen, SerializationContext ctxt) {
                    gen.writeString(value.toString());
                }
            }
        );
        return javaTime;
    }

    /*
     * Support for Hibernate types in Jackson.
     */
    @Bean
    public Hibernate7Module hibernate7Module() {
        return new Hibernate7Module().configure(Feature.SERIALIZE_IDENTIFIER_FOR_LAZY_NOT_LOADED_OBJECTS, true);
    }
}
