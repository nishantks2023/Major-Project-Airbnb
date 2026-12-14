const User = require("../models/user");

module.exports.renderSignupForm = (req, res) => {
  res.render("users/signup.ejs");
};

module.exports.signup = async (req, res, next) => {
  try {
    const username = (req.body.username || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const { password } = req.body;

   
    const emailUser = await User.findOne({ email });
    if (emailUser) {
      req.flash("error", "This email is already registered. Please log in.");
      return res.redirect("/login");
    }
 
    const nameUser = await User.findOne({ username });
    if (nameUser) {
      req.flash(
        "error",
        "This username is already taken. Please log in or choose another username.",
      );
      return res.redirect("/signup");
    }

    const newUser = new User({ email, username });
    const registeredUser = await User.register(newUser, password);
    req.login(registeredUser, (err) => {
      if (err) return next(err);
      req.flash("success", "Welcome to Wanderlust");
      res.redirect("/listings");
    });
  } catch (e) {
    req.flash("error", e.message);
    res.redirect("/signup");
  }
};

module.exports.renderLoginForm = (req, res) => {
  res.render("users/login.ejs");
};

module.exports.login = async (req, res, next) => {
  const username = (req.body.username || "").trim();
  const password = req.body.password || "";

  const user = await User.findOne({ username });
  if (!user) {
    req.flash(
      "error",
      "Username is wrong. No account found with this username.",
    );
    return res.redirect("/login");
  }

  const result = await user.authenticate(password);
  if (!result || !result.user) {
    req.flash("error", "Password is wrong. Please try again.");
    return res.redirect("/login");
  }

  const redirectUrl = res.locals.redirectUrl || "/listings";
  req.login(user, (err) => {
    if (err) return next(err);
    req.flash("success", "Welcome back to Wanderlust!");
    res.redirect(redirectUrl);
  });
};

module.exports.logout = (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.flash("success", "You are logged out!");
    res.redirect("/listings");
  });
};
