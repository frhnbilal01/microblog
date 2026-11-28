# SQE Assignment 3 - Test artifacts for microblog

Application under test: https://github.com/miguelgrinberg/microblog (fork it; put this folder under `tests/`).

## Setup
```bash
git clone <your-fork> && cd microblog
python -m venv venv && source venv/bin/activate
pip install Flask Flask-SQLAlchemy Flask-Migrate Flask-Login Flask-WTF Flask-Mail Flask-Moment flask-babel Flask-HTTPAuth email-validator PyJWT python-dotenv langdetect requests elasticsearch rq redis pytest coverage
export FLASK_APP=microblog.py      # Windows: set FLASK_APP=microblog.py
flask db upgrade && flask run -p 5000
```
(The pinned `requirements.txt` may fail on newer Python; the list above works on Python 3.13.)

## Run the tests (app running on http://localhost:5000, fresh DB recommended)
| Task | Command |
|---|---|
| White-box (from microblog dir) | `python -m coverage run --branch --include=app/auth/routes.py tests/whitebox/test_login_paths.py && python -m coverage report -m` |
| Selenium (needs Chrome + matching chromedriver) | `cd tests/selenium && npm install selenium-webdriver && BASE_URL=http://localhost:5000 node suite.js` (set `CHROMEDRIVER=/path/to/chromedriver` if needed) |
| Postman | import `postman/microblog_collection.json`, or `npx newman run postman/microblog_collection.json` |
| JMeter | `jmeter -n -t jmeter/microblog_load_test.jmx -Jthreads=5 -l results_5users.jtl` then `-Jthreads=20 -l results_20users.jtl`; open the .jtl in a Summary Report listener. `jmeter/loadgen.py` is a stand-in used when JMeter is unavailable. |

Expected: Selenium 16/18 pass (TC17, TC18 expose real defects); Postman 23/25 assertions pass (two DEFECT-CHECK requests fail on purpose).
