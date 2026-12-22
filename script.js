const apiUrl = "https://phish.rmis.org"

function parseJwt(token) {
  var base64Url = token.split(".")[1]
  var base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/")
  var jsonPayload = decodeURIComponent(
    atob(base64)
      .split("")
      .map(function (c) {
        return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)
      })
      .join("")
  )
  return JSON.parse(jsonPayload)
}

function isTokenExpired(token) {
  try {
    const payload = parseJwt(token)
    const now = Math.floor(Date.now() / 1000)
    return payload.exp < now
  } catch (e) {
    return true
  }
}

function showForm(form) {
  document.querySelector("#" + form).style.display = "inherit"
}

function hideMessage() {
  setTimeout(function () {
    document.querySelector("#statusInfo").style.display = "none"
  }, 3000)
}

function clearForms() {
  document.querySelectorAll(".fxn").forEach((el) => (el.style.display = "none"))
}

function isValidToken(jwt) {
  jQuery.ajax({
    method: "GET",
    url: apiUrl + "/files",
    headers: {
      Authorization: "Bearer " + jwt,
      Accept: "*/*",
    },
    success: function (response) {
      const files = response.filter((f) => f.filename !== ".sys")
      loggedIn(files)
    },
    error: function () {
      localStorage.removeItem("RMIS")
      showForm("userLogin")
    },
  })
}

const UPLOAD_HINT =
  'Use the "Choose files" button to select PSC format .csv or .txt files from your computer to upload.'

// File names, the user's email and server messages are shown with textContent,
// never innerHTML, so a crafted file name can't inject HTML or script.
function makeFiles(files) {
  clearForms()

  const intro = document.createElement("div")
  intro.style.marginBottom = "10px"
  intro.textContent = UPLOAD_HINT

  // Static markup only; no server data goes into this string.
  const table = document.createElement("table")
  table.className = "table"
  table.innerHTML =
    '<thead class="thead-light"><tr><th>File Name</th><th>Size</th><th>Date</th></tr></thead><tbody></tbody>'
  const tbody = table.querySelector("tbody")

  files.forEach((file) => {
    const row = tbody.insertRow()
    const name = row.insertCell()
    name.width = 375
    name.style.color = "#277e9f"
    name.style.fontWeight = "700"
    name.textContent = file.filename
    row.insertCell().textContent = file.size
    row.insertCell().textContent = file.modified
  })

  showForm("userUpload")
  document.querySelector("#datafiles").replaceChildren(intro, table)
}

function showMessage(msg, smalltxt) {
  showForm("statusInfo")

  const heading = document.createElement("h4")
  heading.className = "alert-heading"
  heading.textContent = msg
  const parts = [heading]

  if (smalltxt) {
    const detail = document.createElement("p")
    detail.textContent = smalltxt
    parts.push(document.createElement("hr"), detail)
  }

  document.querySelector("#statusInfo").replaceChildren(...parts)
}

function logOut() {
  localStorage.removeItem("RMIS")
  clearForms()
  window.location.reload(true)
}

function loggedIn(res) {
  clearForms()
  let id = parseJwt(localStorage.getItem("RMIS"))
  showForm("userLoggedIn")
  document.querySelector("#navbarDropdown").textContent = id.email

  if (res.length) {
    makeFiles(res)
  } else {
    showMessage("No files uploaded", UPLOAD_HINT)
  }

  document.querySelector(".Uppy").innerHTML = ""

  var uppy = new Uppy.Core({
    debug: true,
    autoProceed: true,
    restrictions: { maxFileSize: 250000000 },
  })

  const { FileInput } = Uppy
  const { StatusBar } = Uppy
  const { XHRUpload } = Uppy

  uppy.use(FileInput, {
    target: ".Uppy",
    pretty: true,
    inputName: "filename",
  })

  uppy.use(StatusBar, {
    target: ".UppyProgressBar",
    hideAfterFinish: true,
  })

  let ak = parseJwt(localStorage.getItem("RMIS")).apikey

  uppy.use(XHRUpload, {
    endpoint: apiUrl + "/files?xapikey=" + ak,
    formData: true,
    fieldName: "upfile",
  })

  uppy.on("upload-success", (file, response) => {
    makeFiles(response.body)
    showMessage("Files uploaded successfully")
    hideMessage()
  })
}

document.addEventListener("DOMContentLoaded", function () {
  const token = localStorage.getItem("RMIS")
  if (!token || isTokenExpired(token)) {
    localStorage.removeItem("RMIS")
    showForm("userLogin")
  } else {
    isValidToken(token)
  }

  document.querySelector("form").addEventListener("submit", function (e) {
    e.preventDefault()
    let formType = jQuery(this).data("form")
    let formData = jQuery("#" + $(this).data("form")).serialize()
    formData = formData.concat("&jwt=true")

    jQuery.ajax({
      method: "POST",
      url: apiUrl + "/bauth",
      data: formData,
      success: function (response) {
        console.log("success")

        if (formType == "loginForm") {
          localStorage.setItem("RMIS", response.token)
          clearForms()
          isValidToken(response.token)
          return
        }
      },
      error: function (response) {
        console.log("error")
        clearForms()
        showForm("userLogin")

        console.log(response)

        let statusCode = response?.responseJSON?.statusCode
        let message =
          response?.responseJSON?.message ||
          response?.responseJSON?.error || // <== handles your case
          "Login failed. Please try again."

        if (statusCode === 404) {
          showMessage("Email or password not found")
        } else {
          showMessage(message)
        }
      },
    })
  })
})
