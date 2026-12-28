import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

public class EnsureSchema {
  public static void main(String[] args) throws Exception {
    String url = System.getenv("KC_DB_URL");
    String user = System.getenv("KC_DB_USERNAME");
    String pass = System.getenv("KC_DB_PASSWORD");
    String schema = System.getenv("KC_DB_SCHEMA");
    if (url == null || url.isEmpty() || schema == null || !schema.matches("[a-zA-Z0-9_]+")) {
      return;
    }

    try (Connection conn = DriverManager.getConnection(url, user, pass);
        Statement stmt = conn.createStatement()) {
      stmt.execute("CREATE SCHEMA IF NOT EXISTS \"" + schema + "\"");
    }
  }
}
