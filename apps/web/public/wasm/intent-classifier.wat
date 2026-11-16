(module
  (func (export "classify") (param $wordHash i32) (result i32)
    local.get $wordHash i32.const 667630371 i32.eq
    if (result i32) i32.const 1
    else local.get $wordHash i32.const -508718309 i32.eq
      if (result i32) i32.const 2 else i32.const 0 end
    end))
