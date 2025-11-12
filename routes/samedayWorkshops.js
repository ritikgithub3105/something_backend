// backend/routes/samedayWorkshops.js
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

router.get("/sameday", async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit || "10", 10)));
    const available = String(req.query.available || "").toLowerCase() === "true";

    // Default date = today
    let { date } = req.query;
    if (!date) {
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      date = `${yyyy}-${mm}-${dd}`; // <-- Fixed template literal
    }

    // ✅ Use your public domain for images
    const sql = `
      SELECT
        c.id AS companyId,
        c.name AS company,
        CASE
          WHEN c.image_url IS NOT NULL AND c.image_url != ''
          THEN CONCAT('https://onesimulation.site', c.image_url)
          ELSE NULL
        END AS imageUrl,
        COUNT(DISTINCT s.id) AS slot_count,
        SUM(COALESCE(booked.bookings_count, 0)) AS total_bookings,
        COALESCE(SUM(center_seats.center_capacity), 0) AS total_capacity,
        GREATEST(
          0,
          COALESCE(SUM(center_seats.center_capacity), 0) - SUM(COALESCE(booked.bookings_count, 0))
        ) AS seats_left
      FROM slots s
      JOIN centers c ON c.id = s.center_id
      LEFT JOIN (
        SELECT bs.slot_id, COUNT(*) AS bookings_count
        FROM booking_seats bs
        JOIN bookings b ON b.id = bs.booking_id
        WHERE b.status = 'CONFIRMED'
        GROUP BY bs.slot_id
      ) booked ON booked.slot_id = s.id
      LEFT JOIN (
        SELECT center_id, COUNT(*) AS center_capacity
        FROM seats
        GROUP BY center_id
      ) center_seats ON center_seats.center_id = s.center_id
      WHERE s.status = 'SCHEDULED' AND s.session_date = ?
      GROUP BY c.id, c.name, c.image_url
      ${available ? "HAVING seats_left > 0" : ""}
      ORDER BY total_bookings DESC, c.name ASC
      LIMIT ?;
    `;

    const [rows] = await pool.query(sql, [date, limit]);

    const formatted = rows.map(r => ({
      id: r.companyId,
      name: r.company,
      company: r.company,
      companyId: r.companyId,
      date,
      bookings: r.total_bookings,
      capacity: r.total_capacity,
      seats_left: r.seats_left,
      imageUrl: r.imageUrl,
    }));

    res.json(formatted);
  } catch (err) {
    console.error("GET /api/workshops/sameday error:", err);
    res.status(500).json({ error: "WORKSHOPS_AGGREGATE_FAILED", detail: err.message });
  }
});

export default router;
