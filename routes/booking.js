const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn } = require("../middleware.js");
const bookingController = require("../controllers/bookings.js");

router
  .route("/listings/:id/book")
  .get(isLoggedIn, wrapAsync(bookingController.renderBookingForm))
  .post(isLoggedIn, wrapAsync(bookingController.createBooking));

router.get("/bookings", isLoggedIn, wrapAsync(bookingController.myBookings));

router.get(
  "/bookings/:bookingId",
  isLoggedIn,
  wrapAsync(bookingController.showBooking),
);

router.post(
  "/bookings/:bookingId/cancel",
  isLoggedIn,
  wrapAsync(bookingController.cancelBooking),
);

router.get(
  "/bookings/:bookingId/pay",
  isLoggedIn,
  wrapAsync(bookingController.renderPay),
);
router.post(
  "/bookings/:bookingId/pay/success",
  isLoggedIn,
  wrapAsync(bookingController.paymentSuccess),
);
router.post(
  "/bookings/:bookingId/pay/cancel",
  isLoggedIn,
  wrapAsync(bookingController.paymentCancel),
);

module.exports = router;
